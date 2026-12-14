"use client"

import * as React from "react"
import * as THREE from "three"
import * as OBC from "@thatopen/components"
import * as OBCF from "@thatopen/components-front"
import type * as FRAGS from "@thatopen/fragments"
import {
  AlertCircle,
  AlertTriangle,
  Eye,
  EyeOff,
  Focus,
  Grid3x3,
  Layers,
  Loader2,
  Plus,
  RotateCcw,
  Scissors,
  Trash2,
  X,
} from "lucide-react"
import { CreateIssueDialog } from "@/components/issues/create-issue-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import {
  getIssueColorBucket,
  ISSUE_SEVERITY_META,
  ISSUE_STATUS_META,
  type IssueWithDetails,
} from "@/lib/sitesync"
import { cn } from "@/lib/utils"

const ISSUE_BUCKET_COLORS: Record<"high" | "medium" | "low", string> = {
  high: "#ef4444",
  medium: "#f97316",
  low: "#eab308",
}

const ISSUE_BUCKET_RANK: Record<"high" | "medium" | "low", number> = {
  low: 1,
  medium: 2,
  high: 3,
}

function getMeshLocalIds(mesh: THREE.Mesh): number[] {
  const ids: number[] = []
  const itemIds = mesh.userData?.itemIds as ArrayLike<number> | undefined
  if (itemIds && typeof itemIds.length === "number") {
    for (let i = 0; i < itemIds.length; i++) {
      const val = Number(itemIds[i])
      if (Number.isFinite(val)) ids.push(val)
    }
  }
  const singleId = mesh.userData?.itemId
  if (typeof singleId === "number" && Number.isFinite(singleId) && !ids.includes(singleId)) {
    ids.push(singleId)
  }
  return ids
}

function collectMeshes(root: THREE.Object3D): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = []
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh && !obj.userData?.isIssueOverlay) {
      meshes.push(obj as THREE.Mesh)
    }
  })
  return meshes
}

interface SelectedElementInfo {
  modelId: string
  localId: number
  guid: string | null
  name: string
  type: string
  level: string | null
  materials: string[]
  properties: { label: string; value: string }[]
}

export interface BimFocusRequest {
  ifcElementId: string
  nonce: number
}

interface IfcViewerCanvasProps {
  ifcSignedUrl: string
  modelName: string
  siteId: string
  currentUserId: string
  canManageIssues?: boolean
  canUploadFiles?: boolean
  issues: IssueWithDetails[]
  focusRequest?: BimFocusRequest | null
  isActiveTab?: boolean
}

function hasAnyMapItems(map: OBC.ModelIdMap): boolean {
  return Object.values(map).some((ids) => ids && ids.size > 0)
}

async function resolveElementIdMap(
  fragments: OBC.FragmentsManager,
  model: FRAGS.FragmentsModel,
  ifcElementId: string,
  validGeometryIds?: Set<number>
): Promise<OBC.ModelIdMap | null> {
  const trimmed = ifcElementId.trim()
  if (!trimmed) return null

  const [resolvedLocalId] = await model.getLocalIdsByGuids([trimmed])
  if (
    resolvedLocalId !== null &&
    resolvedLocalId !== undefined &&
    (!validGeometryIds || validGeometryIds.has(resolvedLocalId))
  ) {
    return { [model.modelId]: new Set([resolvedLocalId]) }
  }

  const guidMap = await fragments.guidsToModelIdMap([trimmed])
  if (hasAnyMapItems(guidMap)) {
    return guidMap
  }

  return null
}

function readAttrValue(attr: unknown): string | null {
  if (attr === null || attr === undefined) return null
  if (typeof attr === "string") return attr.trim() || null
  if (typeof attr === "number" || typeof attr === "boolean") {
    return String(attr)
  }
  if (typeof attr === "object" && "value" in attr) {
    const val = (attr as { value: unknown }).value
    if (val === null || val === undefined) return null
    const str = String(val).trim()
    return str.length > 0 ? str : null
  }
  return null
}

function collectMaterials(node: unknown, out: Set<string>, depth = 0): void {
  if (!node || depth > 5) return
  if (Array.isArray(node)) {
    for (const item of node) {
      collectMaterials(item, out, depth + 1)
    }
    return
  }
  if (typeof node !== "object") return

  const record = node as Record<string, unknown>
  const category = readAttrValue(record._category) ?? ""
  const name =
    readAttrValue(record.Name) ?? readAttrValue(record.LayerSetName)

  if (
    name &&
    (category.toUpperCase().includes("MATERIAL") ||
      "LayerThickness" in record ||
      "Material" in record ||
      depth >= 1)
  ) {
    // Prefer leaf material names when nested deeper, but keep LayerSetName if no deeper layers exist
    const hasDeeperMaterial =
      "ForLayerSet" in record ||
      "MaterialLayers" in record ||
      "Materials" in record ||
      "MaterialConstituents" in record
    if (
      category.toUpperCase() === "IFCMATERIAL" ||
      category.toUpperCase() === "IFCMATERIALLAYERSET" ||
      !hasDeeperMaterial
    ) {
      out.add(name)
    }
  }

  for (const key of [
    "ForLayerSet",
    "MaterialLayers",
    "Material",
    "Materials",
    "MaterialConstituents",
    "RelatingMaterial",
  ]) {
    if (key in record) {
      collectMaterials(record[key], out, depth + 1)
    }
  }
}

function extractLevelName(item: FRAGS.ItemData): string | null {
  const contained = item.ContainedInStructure
  if (!Array.isArray(contained)) return null
  for (const rel of contained) {
    if (!rel || typeof rel !== "object") continue
    const rec = rel as Record<string, unknown>
    const category = (readAttrValue(rec._category) ?? "").toUpperCase()

    if (category === "IFCSPACE" && Array.isArray(rec.Decomposes)) {
      for (const parent of rec.Decomposes) {
        if (!parent || typeof parent !== "object") continue
        const pRec = parent as Record<string, unknown>
        const storeyName =
          readAttrValue(pRec.Name) ?? readAttrValue(pRec.LongName)
        const spaceName =
          readAttrValue(rec.LongName) ?? readAttrValue(rec.Name)
        if (storeyName) {
          return spaceName ? `${storeyName} (${spaceName})` : storeyName
        }
      }
    }

    const name = readAttrValue(rec.Name) ?? readAttrValue(rec.LongName)
    if (name) return name
  }
  return null
}

function extractProperties(item: FRAGS.ItemData): { label: string; value: string }[] {
  const props: { label: string; value: string }[] = []
  const definedBy = item.IsDefinedBy
  if (!Array.isArray(definedBy)) return props

  for (const pset of definedBy) {
    if (!pset || typeof pset !== "object") continue
    const psetRec = pset as Record<string, unknown>
    const psetName = readAttrValue(psetRec.Name)
    const hasProps = psetRec.HasProperties
    if (!Array.isArray(hasProps)) continue

    for (const prop of hasProps) {
      if (!prop || typeof prop !== "object") continue
      const propRec = prop as Record<string, unknown>
      const propName = readAttrValue(propRec.Name)
      const propVal =
        readAttrValue(propRec.NominalValue) ??
        readAttrValue(propRec.Value) ??
        readAttrValue(propRec.Description)
      if (propName && propVal) {
        props.push({
          label: psetName ? `${psetName} · ${propName}` : propName,
          value: propVal,
        })
      }
      if (props.length >= 20) return props
    }
  }
  return props
}

function formatIfcType(rawCategory: string | null): string {
  if (!rawCategory) return "IFC Element"
  return rawCategory.replace(/^IFC/i, "Ifc")
}

/**
 * Interactive WebGL/WASM 3D IFC viewer built with ThatOpen Components + web-ifc + Three.js.
 * Must be imported client-side only (`ssr: false`).
 */
export function IfcViewerCanvas({
  ifcSignedUrl,
  modelName,
  siteId,
  currentUserId,
  canManageIssues = true,
  canUploadFiles = true,
  issues,
  focusRequest = null,
  isActiveTab = true,
}: IfcViewerCanvasProps) {
  const containerRef = React.useRef<HTMLDivElement>(null)
  const componentsRef = React.useRef<OBC.Components | null>(null)
  const worldRef = React.useRef<OBC.SimpleWorld<
    OBC.SimpleScene,
    OBC.OrthoPerspectiveCamera,
    OBC.SimpleRenderer
  > | null>(null)
  const modelRef = React.useRef<FRAGS.FragmentsModel | null>(null)
  const validGeometryIdsRef = React.useRef<Set<number>>(new Set())
  const selectedMapRef = React.useRef<OBC.ModelIdMap | null>(null)
  const issuesRef = React.useRef<IssueWithDetails[]>(issues)
  const focusRequestRef = React.useRef<BimFocusRequest | null>(focusRequest)
  const isModelReadyRef = React.useRef<boolean>(false)
  const colorQueueRef = React.useRef<Promise<void>>(Promise.resolve())
  const clearReapplyTimerRef = React.useRef<number | null>(null)
  const viewUpdateTimerRef = React.useRef<number | null>(null)
  const originalMaterialsRef = React.useRef<
    Map<THREE.Mesh, THREE.Material | THREE.Material[]>
  >(new Map())
  const clonedIssueMaterialsRef = React.useRef<Set<THREE.Material>>(new Set())
  const issueOverlayGroupRef = React.useRef<THREE.Group | null>(null)
  const wireframeRef = React.useRef<boolean>(false)

  const [loadingStage, setLoadingStage] = React.useState<string>(
    "Initializing 3D BIM engine..."
  )
  const [parseProgress, setParseProgress] = React.useState<number>(5)
  const [isLoading, setIsLoading] = React.useState<boolean>(true)
  const [loadError, setLoadError] = React.useState<string | null>(null)

  const [selectedElement, setSelectedElement] =
    React.useState<SelectedElementInfo | null>(null)
  const [loadingProps, setLoadingProps] = React.useState<boolean>(false)
  const [wireframe, setWireframe] = React.useState<boolean>(false)
  const [hasHiddenItems, setHasHiddenItems] = React.useState<boolean>(false)
  const [sectionActive, setSectionActive] = React.useState<boolean>(false)
  const [sectionCount, setSectionCount] = React.useState<number>(0)
  const [createIssueOpen, setCreateIssueOpen] = React.useState<boolean>(false)

  const restoreIssueMaterials = React.useCallback(() => {
    for (const [mesh, originalMaterial] of originalMaterialsRef.current.entries()) {
      mesh.material = originalMaterial
    }
    originalMaterialsRef.current.clear()

    if (issueOverlayGroupRef.current) {
      for (const child of [...issueOverlayGroupRef.current.children]) {
        issueOverlayGroupRef.current.remove(child)
        if ((child as THREE.Mesh).isMesh) {
          ;(child as THREE.Mesh).geometry.dispose()
        }
      }
    }

    for (const mat of clonedIssueMaterialsRef.current) {
      mat.dispose()
    }
    clonedIssueMaterialsRef.current.clear()
  }, [])

  const runApplyIssueColors = React.useCallback(async () => {
    const components = componentsRef.current
    const model = modelRef.current
    const world = worldRef.current
    if (!components || !model || !isModelReadyRef.current) return

    const fragments = components.get(OBC.FragmentsManager)
    if (!fragments.initialized) return

    // Restore original materials first so resolved issues return to normal
    restoreIssueMaterials()

    const allIssues = issuesRef.current
    const openBimIssues = allIssues.filter(
      (issue) => issue.status !== "resolved" && Boolean(issue.ifc_element_id)
    )

    const localIdToBucket = new Map<number, "high" | "medium" | "low">()

    for (const issue of openBimIssues) {
      if (!issue.ifc_element_id) continue
      const bucket = getIssueColorBucket(issue.severity)
      const map = await resolveElementIdMap(
        fragments,
        model,
        issue.ifc_element_id,
        validGeometryIdsRef.current
      )
      if (!map || !hasAnyMapItems(map)) continue

      for (const idSet of Object.values(map)) {
        if (!idSet) continue
        for (const localId of idSet) {
          const prev = localIdToBucket.get(localId)
          if (!prev || ISSUE_BUCKET_RANK[bucket] > ISSUE_BUCKET_RANK[prev]) {
            localIdToBucket.set(localId, bucket)
          }
        }
      }
    }

    if (localIdToBucket.size === 0) {
      if (world?.renderer) {
        await world.renderer.update()
      }
      return
    }

    const cloneWithColor = (
      sourceMat: THREE.Material,
      hexColor: string,
      polygonOffset = false
    ): THREE.Material => {
      const cloned = sourceMat.clone()
      if ("color" in cloned && cloned.color instanceof THREE.Color) {
        cloned.color.set(hexColor)
      }
      cloned.opacity = 1
      cloned.transparent = false
      cloned.depthTest = true
      cloned.depthWrite = true
      if (polygonOffset) {
        cloned.polygonOffset = true
        cloned.polygonOffsetFactor = -2
        cloned.polygonOffsetUnits = -2
      }
      if ("wireframe" in cloned) {
        ;(cloned as THREE.MeshStandardMaterial).wireframe = wireframeRef.current
      }
      cloned.needsUpdate = true
      clonedIssueMaterialsRef.current.add(cloned)
      return cloned
    }

    const selectedLocalIds = new Set<number>()
    if (selectedMapRef.current) {
      for (const idSet of Object.values(selectedMapRef.current)) {
        if (!idSet) continue
        for (const id of idSet) selectedLocalIds.add(id)
      }
    }

    // Track localIds inside batched multi-item tile meshes so neighbor elements aren't tinted
    const batchedLocalIds = new Map<number, { hex: string; sourceMat: THREE.Material | null }>()
    const directlyColoredLocalIds = new Set<number>()

    model.object.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return
      if (obj.userData?.isIssueOverlay) return
      const tileIds = getMeshLocalIds(obj)
      if (tileIds.length === 0) return

      const matchingIds = tileIds.filter(
        (id) => localIdToBucket.has(id) && !selectedLocalIds.has(id)
      )
      if (matchingIds.length === 0) return

      const firstBucket = localIdToBucket.get(matchingIds[0])!
      const allSameBucket =
        matchingIds.length === tileIds.length &&
        matchingIds.every((id) => localIdToBucket.get(id) === firstBucket)

      if (tileIds.length === 1 || allSameBucket) {
        // Direct Three.js material clone on dedicated element mesh
        const hex = ISSUE_BUCKET_COLORS[firstBucket]
        if (!originalMaterialsRef.current.has(obj)) {
          originalMaterialsRef.current.set(obj, obj.material)
        }
        const origMat = originalMaterialsRef.current.get(obj)!
        obj.material = Array.isArray(origMat)
          ? origMat.map((mat) => cloneWithColor(mat, hex))
          : cloneWithColor(origMat, hex)
        for (const id of matchingIds) directlyColoredLocalIds.add(id)
      } else {
        // Batched multi-item tile: color only matching item geometries using a cloned material
        const sampleMat = Array.isArray(obj.material)
          ? (obj.material[0] ?? null)
          : obj.material
        for (const id of matchingIds) {
          const bucket = localIdToBucket.get(id)
          if (bucket && !batchedLocalIds.has(id)) {
            batchedLocalIds.set(id, {
              hex: ISSUE_BUCKET_COLORS[bucket],
              sourceMat: sampleMat,
            })
          }
        }
      }
    })

    // For elements inside batched multi-item tiles (not already directly colored),
    // build Three.js meshes from item geometry with cloned colored materials
    const remainingIds = [...batchedLocalIds.keys()].filter(
      (id) => !directlyColoredLocalIds.has(id)
    )
    if (remainingIds.length > 0) {
      if (!issueOverlayGroupRef.current) {
        const group = new THREE.Group()
        group.name = "sitesync-issue-overlays"
        model.object.add(group)
        issueOverlayGroupRef.current = group
      }
      const [geometriesByItem, visibilityFlags] = await Promise.all([
        model.getItemsGeometry(remainingIds),
        model.getVisible(remainingIds),
      ])
      for (let i = 0; i < remainingIds.length; i++) {
        if (visibilityFlags[i] === false) continue
        const localId = remainingIds[i]
        const info = batchedLocalIds.get(localId)
        const parts = geometriesByItem[i]
        if (!info || !parts) continue

        const baseMat =
          info.sourceMat ??
          new THREE.MeshLambertMaterial({ color: info.hex })
        const overlayMat = cloneWithColor(baseMat, info.hex, true)

        for (const part of parts) {
          if (!part.positions || !part.indices) continue
          const geometry = new THREE.BufferGeometry()
          geometry.setAttribute(
            "position",
            new THREE.BufferAttribute(part.positions, 3)
          )
          if (part.normals) {
            geometry.setAttribute(
              "normal",
              new THREE.BufferAttribute(part.normals, 3)
            )
          } else {
            geometry.computeVertexNormals()
          }
          geometry.setIndex(new THREE.BufferAttribute(part.indices, 1))

          const overlayMesh = new THREE.Mesh(geometry, overlayMat)
          overlayMesh.applyMatrix4(part.transform)
          overlayMesh.userData = { isIssueOverlay: true, localId }
          issueOverlayGroupRef.current.add(overlayMesh)
        }
      }
    }

    if (world?.renderer) {
      await world.renderer.update()
    }
  }, [restoreIssueMaterials])

  const applyIssueColors = React.useCallback(() => {
    const next = colorQueueRef.current.then(
      () => runApplyIssueColors(),
      () => runApplyIssueColors()
    )
    colorQueueRef.current = next
    return next
  }, [runApplyIssueColors])

  const focusOnIfcElement = React.useCallback(async (ifcElementId: string) => {
    const components = componentsRef.current
    const model = modelRef.current
    const world = worldRef.current
    const container = containerRef.current
    if (!components || !model || !world || !isModelReadyRef.current) return

    const fragments = components.get(OBC.FragmentsManager)
    const highlighter = components.get(OBCF.Highlighter)
    const hider = components.get(OBC.Hider)

    const targetMap = await resolveElementIdMap(
      fragments,
      model,
      ifcElementId,
      validGeometryIdsRef.current
    )
    if (!targetMap || !hasAnyMapItems(targetMap)) return

    if (container) {
      const rect = container.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        world.renderer?.resize()
        world.camera?.updateAspect()
      }
    }

    await hider.set(true, targetMap)
    await highlighter.highlightByID("select", targetMap, true, true)
  }, [])

  React.useEffect(() => {
    issuesRef.current = issues
    applyIssueColors()
  }, [issues, applyIssueColors])

  React.useEffect(() => {
    focusRequestRef.current = focusRequest
    if (!focusRequest || !isModelReadyRef.current || !isActiveTab) return

    let cancelled = false
    const frameId = requestAnimationFrame(() => {
      if (!cancelled) {
        focusOnIfcElement(focusRequest.ifcElementId)
      }
    })
    return () => {
      cancelled = true
      cancelAnimationFrame(frameId)
    }
  }, [focusRequest, isActiveTab, focusOnIfcElement])

  React.useEffect(() => {
    if (!isActiveTab) return
    const container = containerRef.current
    const world = worldRef.current
    if (!container || !world?.renderer || !world?.camera) return

    const frameId = requestAnimationFrame(() => {
      const rect = container.getBoundingClientRect()
      if (rect.width > 0 && rect.height > 0) {
        world.renderer?.resize()
        world.camera?.updateAspect()
      }
    })
    return () => cancelAnimationFrame(frameId)
  }, [isActiveTab])

  React.useEffect(() => {
    const container = containerRef.current
    if (!container) return

    let disposed = false
    const abortController = new AbortController()
    let resizeObserver: ResizeObserver | null = null
    let components: OBC.Components | null = null

    async function initAndLoad() {
      try {
        setIsLoading(true)
        setLoadError(null)
        setParseProgress(5)
        setLoadingStage("Initializing 3D BIM engine...")
        setSelectedElement(null)
        selectedMapRef.current = null
        setWireframe(false)
        setHasHiddenItems(false)
        setSectionActive(false)
        setSectionCount(0)

        if (!container) return
        container.replaceChildren()

        components = new OBC.Components()
        componentsRef.current = components

        const worlds = components.get(OBC.Worlds)
        const world = worlds.create<
          OBC.SimpleScene,
          OBC.OrthoPerspectiveCamera,
          OBC.SimpleRenderer
        >()
        worldRef.current = world

        world.scene = new OBC.SimpleScene(components)
        world.scene.setup()
        world.scene.three.background = new THREE.Color("#0d1b2a")

        world.renderer = new OBC.SimpleRenderer(components, container)
        world.camera = new OBC.OrthoPerspectiveCamera(components)
        world.camera.orbitMinDistance = 0.2
        world.camera.orbitMaxDistance = Infinity

        components.init()

        const grids = components.get(OBC.Grids)
        grids.create(world)

        // Resize renderer cleanly when container size changes (skip hidden 0x0 tab state)
        resizeObserver = new ResizeObserver(() => {
          if (disposed || !world.renderer || !world.camera) return
          const rect = container.getBoundingClientRect()
          if (rect.width > 0 && rect.height > 0) {
            world.renderer.resize()
            world.camera.updateAspect()
          }
        })
        resizeObserver.observe(container)

        // Initialize FragmentsManager with local worker served from /public
        const fragments = components.get(OBC.FragmentsManager)
        fragments.init("/fragments-worker.mjs")

        world.camera.controls.addEventListener("rest", () => {
          if (!disposed && fragments.initialized) {
            fragments.core.update(true)
          }
        })

        // Configure IfcLoader to load web-ifc.wasm from /public (no external CDN)
        const ifcLoader = components.get(OBC.IfcLoader)
        await ifcLoader.setup({
          autoSetWasm: false,
          wasm: {
            path: "/",
            absolute: true,
          },
        })

        if (disposed) {
          components.dispose()
          return
        }

        // Configure selection Highlighter (issue coloring handled directly via Three.js materials)
        const highlighter = components.get(OBCF.Highlighter)
        highlighter.setup({
          world,
          selectMaterialDefinition: {
            color: new THREE.Color("#38bdf8"),
            opacity: 1,
            transparent: false,
            renderedFaces: 0,
            preserveOriginalMaterial: true,
            _explicitProps: ["color", "opacity", "transparent"],
          } as OBCF.HighlightStyle,
        })

        // Configure Clipper for section planes
        const clipper = components.get(OBC.Clipper)
        clipper.enabled = false
        clipper.onAfterCreate.add(() => {
          if (!disposed) setSectionCount(clipper.list.size)
        })
        clipper.onAfterDelete.add(() => {
          if (!disposed) setSectionCount(clipper.list.size)
        })

        // Listen for element clicks / clears
        highlighter.events.select.onHighlight.add(async (modelIdMap) => {
          if (disposed) return
          selectedMapRef.current = modelIdMap

          const firstEntry = Object.entries(modelIdMap).find(
            ([, ids]) => ids && ids.size > 0
          )
          if (!firstEntry) {
            setSelectedElement(null)
            return
          }

          const [modelId, idSet] = firstEntry
          const localId = [...idSet][0]
          const model = fragments.list.get(modelId)
          if (!model || localId === undefined) return

          setLoadingProps(true)
          try {
            const [item] = await model.getItemsData([localId], {
              attributesDefault: true,
              relations: {
                ContainedInStructure: { attributes: true, relations: true },
                HasAssociations: { attributes: true, relations: true },
                IsDefinedBy: { attributes: true, relations: true },
              },
            })

            if (disposed) return

            if (!item) {
              setSelectedElement({
                modelId,
                localId,
                guid: null,
                name: `Element #${localId}`,
                type: "IFC Element",
                level: null,
                materials: [],
                properties: [],
              })
              return
            }

            const materialSet = new Set<string>()
            collectMaterials(item.HasAssociations, materialSet)

            const name =
              readAttrValue(item.Name) ??
              readAttrValue(item.LongName) ??
              readAttrValue(item.ObjectType) ??
              `Element #${localId}`

            const rawType =
              readAttrValue(item._category) ??
              readAttrValue(item.ObjectType)

            setSelectedElement({
              modelId,
              localId,
              guid: readAttrValue(item._guid),
              name,
              type: formatIfcType(rawType),
              level: extractLevelName(item),
              materials: Array.from(materialSet),
              properties: extractProperties(item),
            })
          } catch {
            if (!disposed) {
              setSelectedElement({
                modelId,
                localId,
                guid: null,
                name: `Element #${localId}`,
                type: "IFC Element",
                level: null,
                materials: [],
                properties: [],
              })
            }
          } finally {
            if (!disposed) setLoadingProps(false)
          }
        })

        highlighter.events.select.onClear.add(() => {
          if (disposed) return
          selectedMapRef.current = null
          setSelectedElement(null)
          if (clearReapplyTimerRef.current !== null) {
            window.clearTimeout(clearReapplyTimerRef.current)
          }
          clearReapplyTimerRef.current = window.setTimeout(() => {
            clearReapplyTimerRef.current = null
            if (!disposed) {
              void applyIssueColors()
            }
          }, 60)
        })

        // Fetch IFC file bytes
        setLoadingStage("Downloading IFC model...")
        setParseProgress(12)

        const response = await fetch(ifcSignedUrl, {
          signal: abortController.signal,
        })
        if (!response.ok) {
          throw new Error(
            `Failed to download IFC model (HTTP ${response.status})`
          )
        }

        let bytes: Uint8Array
        const contentLengthHeader = response.headers.get("Content-Length")
        const totalBytes = contentLengthHeader ? Number(contentLengthHeader) : 0

        if (response.body && totalBytes > 0) {
          const reader = response.body.getReader()
          const chunks: Uint8Array[] = []
          let received = 0
          while (true) {
            const { done, value } = await reader.read()
            if (done) break
            if (value) {
              chunks.push(value)
              received += value.length
              const dlPercent = Math.min(1, received / totalBytes)
              setParseProgress(Math.round(12 + dlPercent * 23))
            }
          }
          bytes = new Uint8Array(received)
          let offset = 0
          for (const chunk of chunks) {
            bytes.set(chunk, offset)
            offset += chunk.length
          }
        } else {
          const buffer = await response.arrayBuffer()
          bytes = new Uint8Array(buffer)
          setParseProgress(35)
        }

        if (disposed) {
          components.dispose()
          return
        }

        // Parse IFC via web-ifc WASM into FragmentsModel
        setLoadingStage("Parsing IFC geometry & BIM properties...")
        const model = await ifcLoader.load(bytes, true, modelName, {
          processData: {
            progressCallback: (progress) => {
              if (!disposed) {
                const pct = Math.round(35 + Math.min(1, Math.max(0, progress)) * 60)
                setParseProgress(pct)
              }
            },
          },
        })

        if (disposed) {
          components.dispose()
          return
        }

        model.useCamera(world.camera.three)
        world.scene.three.add(model.object)
        modelRef.current = model
        model.onViewUpdated.add(() => {
          if (disposed || !isModelReadyRef.current) return
          if (viewUpdateTimerRef.current !== null) {
            window.clearTimeout(viewUpdateTimerRef.current)
          }
          viewUpdateTimerRef.current = window.setTimeout(() => {
            viewUpdateTimerRef.current = null
            if (!disposed) void applyIssueColors()
          }, 80)
        })
        const geomIds = await model.getItemsIdsWithGeometry()
        validGeometryIdsRef.current = new Set(geomIds)
        isModelReadyRef.current = true

        await fragments.core.update(true)
        await world.camera.fit(collectMeshes(model.object), 1.35)
        await applyIssueColors()

        if (!disposed) {
          setParseProgress(100)
          setIsLoading(false)
          if (focusRequestRef.current) {
            await focusOnIfcElement(focusRequestRef.current.ifcElementId)
          }
        }
      } catch (err) {
        if (disposed || abortController.signal.aborted) return
        setLoadError(
          err instanceof Error
            ? err.message
            : "Failed to load 3D IFC model."
        )
        setIsLoading(false)
      }
    }

    initAndLoad()

    return () => {
      disposed = true
      isModelReadyRef.current = false
      if (clearReapplyTimerRef.current !== null) {
        window.clearTimeout(clearReapplyTimerRef.current)
        clearReapplyTimerRef.current = null
      }
      if (viewUpdateTimerRef.current !== null) {
        window.clearTimeout(viewUpdateTimerRef.current)
        viewUpdateTimerRef.current = null
      }
      restoreIssueMaterials()
      issueOverlayGroupRef.current = null
      validGeometryIdsRef.current = new Set()
      abortController.abort()
      resizeObserver?.disconnect()
      modelRef.current = null
      worldRef.current = null
      if (componentsRef.current) {
        try {
          componentsRef.current.dispose()
        } catch {
          // Ignore disposal errors during unmount
        }
        componentsRef.current = null
      }
      container.replaceChildren()
    }
  }, [ifcSignedUrl, modelName, applyIssueColors, focusOnIfcElement, restoreIssueMaterials])

  async function handleResetView() {
    const world = worldRef.current
    const model = modelRef.current
    if (!world || !model) return
    await world.camera.fit(collectMeshes(model.object), 1.35)
    await applyIssueColors()
  }

  function handleToggleWireframe() {
    const model = modelRef.current
    if (!model) return
    const next = !wireframe
    wireframeRef.current = next
    model.object.traverse((obj) => {
      if ("material" in obj && obj.material) {
        const mats = Array.isArray(obj.material)
          ? obj.material
          : [obj.material]
        for (const mat of mats) {
          if (mat && "wireframe" in mat) {
            ;(mat as THREE.MeshStandardMaterial).wireframe = next
            mat.needsUpdate = true
          }
        }
      }
    })
    setWireframe(next)
  }

  async function handleIsolateSelected() {
    const components = componentsRef.current
    const selectedMap = selectedMapRef.current
    if (!components || !selectedMap) return

    const hider = components.get(OBC.Hider)
    await hider.isolate(selectedMap)
    setHasHiddenItems(true)
  }

  async function handleHideSelected() {
    const components = componentsRef.current
    const selectedMap = selectedMapRef.current
    if (!components || !selectedMap) return

    const hider = components.get(OBC.Hider)
    const highlighter = components.get(OBCF.Highlighter)
    await hider.set(false, selectedMap)
    await highlighter.clear("select")
    selectedMapRef.current = null
    setSelectedElement(null)
    setHasHiddenItems(true)
    await applyIssueColors()
  }

  async function handleShowAll() {
    const components = componentsRef.current
    if (!components) return

    const hider = components.get(OBC.Hider)
    await hider.set(true)
    setHasHiddenItems(false)
    await applyIssueColors()
  }

  function handleToggleSection() {
    const components = componentsRef.current
    const world = worldRef.current
    const model = modelRef.current
    if (!components || !world || !model) return

    const clipper = components.get(OBC.Clipper)

    if (!sectionActive) {
      clipper.enabled = true
      if (clipper.list.size === 0) {
        const box = new THREE.Box3().setFromObject(model.object)
        const center = new THREE.Vector3()
        box.getCenter(center)
        clipper.createFromNormalAndCoplanarPoint(
          world,
          new THREE.Vector3(0, -1, 0),
          center
        )
      }
      setSectionCount(clipper.list.size)
      setSectionActive(true)
    } else {
      clipper.deleteAll()
      clipper.enabled = false
      setSectionCount(0)
      setSectionActive(false)
    }
  }

  function handleClearSections() {
    const components = componentsRef.current
    if (!components) return
    const clipper = components.get(OBC.Clipper)
    clipper.deleteAll()
    clipper.enabled = false
    setSectionCount(0)
    setSectionActive(false)
  }

  async function handleClearSelection() {
    const components = componentsRef.current
    if (!components) return
    const highlighter = components.get(OBCF.Highlighter)
    await highlighter.clear("select")
    selectedMapRef.current = null
    setSelectedElement(null)
    await applyIssueColors()
  }

  return (
    <div className="space-y-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card p-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleResetView}
            disabled={isLoading || !!loadError}
            className="h-8 gap-1.5 text-xs"
          >
            <RotateCcw className="size-3.5" />
            <span>Reset view</span>
          </Button>

          <Button
            type="button"
            variant={wireframe ? "default" : "outline"}
            size="sm"
            onClick={handleToggleWireframe}
            disabled={isLoading || !!loadError}
            className={cn(
              "h-8 gap-1.5 text-xs",
              wireframe && "bg-safety text-safety-foreground hover:bg-safety/90"
            )}
          >
            <Grid3x3 className="size-3.5" />
            <span>Wireframe</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleIsolateSelected}
            disabled={isLoading || !!loadError || !selectedElement}
            className="h-8 gap-1.5 text-xs"
          >
            <Focus className="size-3.5" />
            <span>Isolate</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleHideSelected}
            disabled={isLoading || !!loadError || !selectedElement}
            className="h-8 gap-1.5 text-xs"
          >
            <EyeOff className="size-3.5" />
            <span>Hide</span>
          </Button>

          {hasHiddenItems && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleShowAll}
              className="h-8 gap-1.5 text-xs"
            >
              <Eye className="size-3.5" />
              <span>Show all</span>
            </Button>
          )}

          <Button
            type="button"
            variant={sectionActive ? "default" : "outline"}
            size="sm"
            onClick={handleToggleSection}
            disabled={isLoading || !!loadError}
            className={cn(
              "h-8 gap-1.5 text-xs",
              sectionActive &&
                "bg-safety text-safety-foreground hover:bg-safety/90"
            )}
          >
            <Scissors className="size-3.5" />
            <span>Section plane</span>
          </Button>

          {sectionCount > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleClearSections}
              className="h-8 gap-1 text-xs text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="size-3.5" />
              <span>Clear ({sectionCount})</span>
            </Button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 px-2 text-[11px] text-muted-foreground">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1">
              <span className="size-2.5 rounded-full bg-red-600" />
              Critical/High
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="size-2.5 rounded-full bg-orange-500" />
              Medium
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="size-2.5 rounded-full bg-yellow-500" />
              Low
            </span>
          </div>
          <span className="hidden xl:inline">
            • Orbit / Pan / Zoom • Click element to inspect
          </span>
        </div>
      </div>

      {/* Viewer Stage + Element Properties Panel */}
      <div className="grid gap-4 lg:grid-cols-12">
        <div
          className={cn(
            "relative h-[460px] overflow-hidden rounded-xl border border-border bg-[#0d1b2a] sm:h-[560px]",
            selectedElement ? "lg:col-span-8" : "lg:col-span-12"
          )}
        >
          {/* Three.js Canvas Mount */}
          <div ref={containerRef} className="size-full" />

          {/* Parsing Progress Overlay */}
          {isLoading && !loadError && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#0d1b2a]/90 px-6 text-center text-white backdrop-blur-xs">
              <Loader2 className="mb-3 size-8 animate-spin text-safety" />
              <p className="text-sm font-medium">{loadingStage}</p>
              <div className="mt-3 w-full max-w-xs space-y-1.5">
                <Progress
                  value={parseProgress}
                  className="w-full [&_[data-slot=progress-indicator]]:bg-safety [&_[data-slot=progress-track]]:h-2 [&_[data-slot=progress-track]]:bg-white/15"
                />
                <p className="text-xs text-white/70 tabular-nums">
                  {parseProgress}%
                </p>
              </div>
            </div>
          )}

          {/* Error Overlay */}
          {loadError && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-[#0d1b2a]/95 px-6 text-center text-white">
              <AlertCircle className="mb-2 size-8 text-red-400" />
              <p className="text-sm font-semibold">
                Could not load 3D IFC model
              </p>
              <p className="mt-1 max-w-md text-xs text-white/70">{loadError}</p>
            </div>
          )}
        </div>

        {/* Element Properties Side Panel */}
        {selectedElement && (
          <aside
            aria-label="Selected BIM element properties"
            className="flex h-[460px] flex-col overflow-hidden rounded-xl border border-border bg-card sm:h-[560px] lg:col-span-4"
          >
            <div className="flex items-start justify-between gap-2 border-b border-border/70 px-4 py-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Badge
                    variant="outline"
                    className="border-safety/30 bg-safety/10 text-[11px] text-safety"
                  >
                    {selectedElement.type}
                  </Badge>
                  {loadingProps && (
                    <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
                  )}
                </div>
                <h4 className="mt-1.5 truncate text-sm font-semibold text-foreground">
                  {selectedElement.name}
                </h4>
              </div>

              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={handleClearSelection}
                aria-label="Clear selection"
              >
                <X className="size-4" />
              </Button>
            </div>

              <div className="border-b border-border/70 px-4 py-3">
                {canManageIssues ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setCreateIssueOpen(true)}
                    className="h-9 w-full gap-1.5 bg-safety text-safety-foreground hover:bg-safety/90"
                  >
                    <Plus className="size-4" />
                    <span>Create Issue</span>
                  </Button>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    View-only BIM access (issue creation disabled)
                  </p>
                )}
              </div>

              <div className="flex-1 space-y-4 overflow-y-auto p-4 text-sm">
                {(() => {
                  const linkedIssues = issues.filter(
                    (issue) =>
                      (selectedElement.guid &&
                        issue.ifc_element_id === selectedElement.guid) ||
                      issue.ifc_element_id === String(selectedElement.localId)
                  )
                  if (linkedIssues.length === 0) return null
                  return (
                    <div className="space-y-2">
                      <h5 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                        <AlertTriangle className="size-3.5 text-safety" />
                        Linked Issues ({linkedIssues.length})
                      </h5>
                      <div className="space-y-2">
                        {linkedIssues.map((issue) => (
                          <div
                            key={issue.id}
                            className="rounded-lg border border-border/80 bg-muted/25 p-2.5 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <Badge
                                variant="outline"
                                className={
                                  ISSUE_SEVERITY_META[issue.severity].className
                                }
                              >
                                {ISSUE_SEVERITY_META[issue.severity].label}
                              </Badge>
                              <Badge
                                variant="outline"
                                className={
                                  ISSUE_STATUS_META[issue.status].className
                                }
                              >
                                {ISSUE_STATUS_META[issue.status].label}
                              </Badge>
                            </div>
                            <p className="mt-1.5 font-medium text-foreground">
                              {issue.title}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )
                })()}
              <div className="grid gap-2.5">
                <div className="rounded-lg border border-border/70 bg-muted/30 p-3">
                  <span className="text-[11px] font-medium text-muted-foreground uppercase">
                    Name
                  </span>
                  <p className="mt-0.5 text-sm font-medium text-foreground">
                    {selectedElement.name}
                  </p>
                </div>

                <div className="rounded-lg border border-border/70 bg-muted/30 p-3">
                  <span className="text-[11px] font-medium text-muted-foreground uppercase">
                    IFC Type
                  </span>
                  <p className="mt-0.5 text-sm font-medium text-foreground">
                    {selectedElement.type}
                  </p>
                </div>

                <div className="rounded-lg border border-border/70 bg-muted/30 p-3">
                  <span className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground uppercase">
                    <Layers className="size-3" />
                    Level / Storey
                  </span>
                  <p className="mt-0.5 text-sm font-medium text-foreground">
                    {selectedElement.level ?? "Not specified"}
                  </p>
                </div>

                <div className="rounded-lg border border-border/70 bg-muted/30 p-3">
                  <span className="text-[11px] font-medium text-muted-foreground uppercase">
                    Material
                  </span>
                  <p className="mt-0.5 text-sm font-medium text-foreground">
                    {selectedElement.materials.length > 0
                      ? selectedElement.materials.join(", ")
                      : "Not specified"}
                  </p>
                </div>

                <div className="rounded-lg border border-border/70 bg-muted/20 p-3">
                  <span className="text-[11px] font-medium text-muted-foreground uppercase">
                    Identifiers
                  </span>
                  <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                    Local ID: {selectedElement.localId}
                  </p>
                  {selectedElement.guid && (
                    <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground">
                      GUID: {selectedElement.guid}
                    </p>
                  )}
                </div>
              </div>

              {selectedElement.properties.length > 0 && (
                <div className="space-y-2">
                  <h5 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                    Property Sets
                  </h5>
                  <div className="divide-y divide-border/60 rounded-lg border border-border/70">
                    {selectedElement.properties.map((prop, idx) => (
                      <div
                        key={`${prop.label}-${idx}`}
                        className="flex items-start justify-between gap-2 px-3 py-2 text-xs"
                      >
                        <span className="text-muted-foreground">
                          {prop.label}
                        </span>
                        <span className="text-right font-medium text-foreground">
                          {prop.value}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>

      {selectedElement && canManageIssues && (
        <CreateIssueDialog
          siteId={siteId}
          currentUserId={currentUserId}
          open={createIssueOpen}
          onOpenChange={setCreateIssueOpen}
          onCreated={handleClearSelection}
          canUploadFiles={canUploadFiles}
          ifcElement={{
            id: selectedElement.guid ?? String(selectedElement.localId),
            label: selectedElement.name,
            type: selectedElement.type,
          }}
        />
      )}
    </div>
  )
}
