import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js'

const gltfLoader = new GLTFLoader()
const glbCache = new Map<string, Promise<THREE.Group>>()

/** Cached GLB loader returning an independent cloned Group (never throws on network/404; returns null) */
export async function loadGLB(url: string): Promise<THREE.Group | null> {
  try {
    let p = glbCache.get(url)
    if (!p) {
      p = new Promise<THREE.Group>((resolve, reject) => {
        gltfLoader.load(
          url,
          (gltf) => resolve(gltf.scene),
          undefined,
          (err) => reject(err),
        )
      })
      glbCache.set(url, p)
    }
    const base = await p
    return base.clone(true)
  } catch {
    glbCache.delete(url)
    return null
  }
}

export type LabelVariant = 'dark' | 'light' | 'accent'

export interface Lab3DContext {
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  renderer: THREE.WebGLRenderer
  controls: OrbitControls
  flyTo: (pos: [number, number, number], target: [number, number, number]) => void
  createLabel: (text: string, variant?: LabelVariant) => CSS2DObject
}

export interface Lab3DDragConfig {
  canDrag: (obj: THREE.Object3D) => string | null
  onStart?: (dragId: string, ctx: Lab3DContext) => void
  onMove: (dragId: string, ray: THREE.Ray, ctx: Lab3DContext) => void
  onEnd?: (dragId: string, ctx: Lab3DContext) => void
}

export interface Lab3DViewportProps {
  background?: number
  cameraPos?: [number, number, number]
  cameraTarget?: [number, number, number]
  fov?: number
  useEnvironment?: boolean
  className?: string
  onInit: (ctx: Lab3DContext) => (() => void) | void
  onFrame?: (dt: number, elapsed: number, ctx: Lab3DContext) => void
  onObjectClick?: (clickableId: string, object: THREE.Object3D, ctx: Lab3DContext) => void
  onDrag?: Lab3DDragConfig
  onReady?: (ctx: Lab3DContext) => void
}

function buildLabelElement(text: string, variant: LabelVariant): HTMLDivElement {
  const div = document.createElement('div')
  div.textContent = text
  div.style.pointerEvents = 'none'
  div.style.whiteSpace = 'nowrap'
  div.style.fontFamily = 'system-ui, -apple-system, sans-serif'
  div.style.fontSize = '11px'
  div.style.fontWeight = '800'
  div.style.padding = '2px 7px'
  div.style.borderRadius = '8px'
  div.style.lineHeight = '1.3'
  div.style.userSelect = 'none'
  if (variant === 'light') {
    div.style.background = 'rgba(255, 255, 255, 0.90)'
    div.style.color = '#0f172a'
    div.style.border = '1px solid rgba(148, 163, 184, 0.55)'
    div.style.boxShadow = '0 2px 6px rgba(15, 23, 42, 0.12)'
  } else if (variant === 'accent') {
    div.style.background = 'rgba(79, 70, 229, 0.92)'
    div.style.color = '#ffffff'
    div.style.border = '1px solid rgba(165, 180, 252, 0.7)'
    div.style.boxShadow = '0 2px 8px rgba(79, 70, 229, 0.35)'
  } else {
    div.style.background = 'rgba(15, 23, 42, 0.84)'
    div.style.color = '#f8fafc'
    div.style.border = '1px solid rgba(100, 116, 139, 0.55)'
    div.style.boxShadow = '0 2px 8px rgba(0, 0, 0, 0.35)'
  }
  return div
}

export function Lab3DViewport({
  background = 0xf1f5f9,
  cameraPos = [5, 4, 7],
  cameraTarget = [0, 1, 0],
  fov = 45,
  useEnvironment = true,
  className = 'w-full h-full',
  onInit,
  onFrame,
  onObjectClick,
  onDrag,
  onReady,
}: Lab3DViewportProps) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const onFrameRef = useRef(onFrame)
  const onClickRef = useRef(onObjectClick)
  const onDragRef = useRef(onDrag)
  onFrameRef.current = onFrame
  onClickRef.current = onObjectClick
  onDragRef.current = onDrag

  useEffect(() => {
    const el = hostRef.current
    if (!el) return

    const scene = new THREE.Scene()
    scene.background = new THREE.Color(background)

    const w = Math.max(300, el.clientWidth)
    const h = Math.max(260, el.clientHeight)
    const camera = new THREE.PerspectiveCamera(fov, w / h, 0.1, 400)
    camera.position.set(cameraPos[0], cameraPos[1], cameraPos[2])

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    } catch {
      el.innerHTML =
        '<div style="padding:24px;color:#64748b;font-size:13px;font-weight:700;">WebGL недоступен в этом браузере. Включите аппаратное ускорение.</div>'
      return
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(w, h)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.08

    // Studio HDRI reflections via RoomEnvironment (zero network fetch!)
    let envRT: THREE.WebGLRenderTarget | null = null
    if (useEnvironment) {
      const pmrem = new THREE.PMREMGenerator(renderer)
      const roomEnv = new RoomEnvironment()
      envRT = pmrem.fromScene(roomEnv, 0.04)
      scene.environment = envRT.texture
      roomEnv.dispose()
      pmrem.dispose()
    }

    // CSS2DRenderer for crisp 3D labels strictly underneath UI z-30 cards
    const labelRenderer = new CSS2DRenderer()
    labelRenderer.setSize(w, h)
    labelRenderer.domElement.style.position = 'absolute'
    labelRenderer.domElement.style.top = '0'
    labelRenderer.domElement.style.left = '0'
    labelRenderer.domElement.style.pointerEvents = 'none'
    labelRenderer.domElement.style.zIndex = '10'
    labelRenderer.domElement.style.overflow = 'hidden'

    el.style.position = 'relative'
    el.innerHTML = ''
    el.appendChild(renderer.domElement)
    el.appendChild(labelRenderer.domElement)
    renderer.domElement.style.display = 'block'
    renderer.domElement.style.width = '100%'
    renderer.domElement.style.height = '100%'
    renderer.domElement.style.touchAction = 'none'

    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.maxDistance = 120
    controls.minDistance = 1.5
    controls.target.set(cameraTarget[0], cameraTarget[1], cameraTarget[2])
    controls.update()

    // Smooth camera fly-to state (cancelled on manual drag)
    let flyDestPos: THREE.Vector3 | null = null
    let flyDestTarget: THREE.Vector3 | null = null
    const cancelFly = () => {
      flyDestPos = null
      flyDestTarget = null
    }
    controls.addEventListener('start', cancelFly)

    const ctx: Lab3DContext = {
      scene,
      camera,
      renderer,
      controls,
      flyTo: (pos, target) => {
        flyDestPos = new THREE.Vector3(pos[0], pos[1], pos[2])
        flyDestTarget = new THREE.Vector3(target[0], target[1], target[2])
      },
      createLabel: (text, variant = 'dark') => new CSS2DObject(buildLabelElement(text, variant)),
    }

    const userCleanup = onInit(ctx)
    onReady?.(ctx)

    // Pointer raycasting for click + 3D direct object dragging + hover cursor
    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()
    let downX = 0
    let downY = 0
    let activeDragId: string | null = null

    const setPointerRay = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect()
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(pointer, camera)
    }

    const findDraggable = (hits: THREE.Intersection[]): string | null => {
      const cfg = onDragRef.current
      if (!cfg) return null
      for (const hit of hits) {
        let obj: THREE.Object3D | null = hit.object
        while (obj) {
          const id = cfg.canDrag(obj)
          if (id) return id
          obj = obj.parent
        }
      }
      return null
    }

    const findClickable = (hits: THREE.Intersection[]): { id: string; obj: THREE.Object3D } | null => {
      for (const hit of hits) {
        let obj: THREE.Object3D | null = hit.object
        while (obj) {
          if (obj.userData?.clickableId) {
            return { id: String(obj.userData.clickableId), obj }
          }
          obj = obj.parent
        }
      }
      return null
    }

    const onPointerDown = (e: PointerEvent) => {
      downX = e.clientX
      downY = e.clientY
      if (onDragRef.current) {
        setPointerRay(e)
        const hits = raycaster.intersectObjects(scene.children, true)
        const dragId = findDraggable(hits)
        if (dragId) {
          activeDragId = dragId
          controls.enabled = false
          cancelFly()
          renderer.domElement.style.cursor = 'grabbing'
          try {
            renderer.domElement.setPointerCapture(e.pointerId)
          } catch {
            // ignore synthetic pointer events
          }
          onDragRef.current.onStart?.(dragId, ctx)
          onDragRef.current.onMove(dragId, raycaster.ray, ctx)
        }
      }
    }

    const onPointerMove = (e: PointerEvent) => {
      if (activeDragId && onDragRef.current) {
        setPointerRay(e)
        onDragRef.current.onMove(activeDragId, raycaster.ray, ctx)
        return
      }
      // Subtle cursor affordance on hover (desktop)
      if (e.pointerType === 'mouse' && (onDragRef.current || onClickRef.current)) {
        setPointerRay(e)
        const hits = raycaster.intersectObjects(scene.children, true)
        if (findDraggable(hits)) {
          renderer.domElement.style.cursor = 'grab'
        } else if (onClickRef.current && findClickable(hits)) {
          renderer.domElement.style.cursor = 'pointer'
        } else {
          renderer.domElement.style.cursor = 'default'
        }
      }
    }

    const finishDrag = (e: PointerEvent) => {
      if (!activeDragId) return
      const id = activeDragId
      activeDragId = null
      controls.enabled = true
      renderer.domElement.style.cursor = 'default'
      try {
        renderer.domElement.releasePointerCapture(e.pointerId)
      } catch {
        // ignore
      }
      onDragRef.current?.onEnd?.(id, ctx)
    }

    const onPointerUp = (e: PointerEvent) => {
      if (activeDragId) {
        finishDrag(e)
        return
      }
      if (!onClickRef.current) return
      const dist = Math.hypot(e.clientX - downX, e.clientY - downY)
      if (dist > 6) return
      setPointerRay(e)
      const hits = raycaster.intersectObjects(scene.children, true)
      const found = findClickable(hits)
      if (found) {
        onClickRef.current(found.id, found.obj, ctx)
      }
    }

    renderer.domElement.addEventListener('pointerdown', onPointerDown)
    renderer.domElement.addEventListener('pointermove', onPointerMove)
    renderer.domElement.addEventListener('pointerup', onPointerUp)
    renderer.domElement.addEventListener('pointercancel', finishDrag)

    // Responsive ResizeObserver
    const ro = new ResizeObserver(() => {
      const nw = Math.max(240, el.clientWidth)
      const nh = Math.max(220, el.clientHeight)
      camera.aspect = nw / nh
      camera.updateProjectionMatrix()
      renderer.setSize(nw, nh)
      labelRenderer.setSize(nw, nh)
    })
    ro.observe(el)

    let rafId = 0
    let lastTime = performance.now()
    const startTime = lastTime
    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick)
      const dt = Math.max(0, Math.min(0.05, (now - lastTime) / 1000))
      lastTime = now
      const elapsed = (now - startTime) / 1000

      if (flyDestPos && flyDestTarget) {
        const alpha = 1 - Math.exp(-5 * dt)
        camera.position.lerp(flyDestPos, alpha)
        controls.target.lerp(flyDestTarget, alpha)
        if (camera.position.distanceTo(flyDestPos) < 0.04 && controls.target.distanceTo(flyDestTarget) < 0.04) {
          camera.position.copy(flyDestPos)
          controls.target.copy(flyDestTarget)
          cancelFly()
        }
      }

      onFrameRef.current?.(dt, elapsed, ctx)
      controls.update()
      renderer.render(scene, camera)
      labelRenderer.render(scene, camera)
    }
    rafId = requestAnimationFrame(tick)

    return () => {
      cancelAnimationFrame(rafId)
      ro.disconnect()
      controls.removeEventListener('start', cancelFly)
      renderer.domElement.removeEventListener('pointerdown', onPointerDown)
      renderer.domElement.removeEventListener('pointermove', onPointerMove)
      renderer.domElement.removeEventListener('pointerup', onPointerUp)
      renderer.domElement.removeEventListener('pointercancel', finishDrag)
      if (typeof userCleanup === 'function') userCleanup()
      controls.dispose()
      if (envRT) envRT.dispose()
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) (obj as THREE.Mesh).geometry.dispose()
        const mat = (obj as THREE.Mesh).material
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose())
        else if (mat) mat.dispose()
      })
      renderer.dispose()
      el.innerHTML = ''
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [background, useEnvironment])

  return <div ref={hostRef} className={className} />
}
