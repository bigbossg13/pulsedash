'use client'
// 3D view of the team's robot CAD. three.js and its loaders are imported only
// when this mounts, so displays without the Robot widget never download them.
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import type { CadFormat } from '@/lib/cad'
import { useT } from '@/lib/i18n'

export type CadSource =
  | { kind: 'blob'; data: Blob; format: CadFormat; name: string }
  | { kind: 'url'; url: string; format: CadFormat }
  | { kind: 'demo' }

/* eslint-disable @typescript-eslint/no-explicit-any */
type Handle = { controls: any; model: any; camera: any; fit: () => void }

export default function RobotViewer({ source, color, spin, label }: {
  source: CadSource
  /** Material color for formats without their own (STL, plain OBJ). */
  color: string
  spin: boolean
  /** Accessible description of what the model shows. */
  label: string
}) {
  const tr = useT()
  const host = useRef<HTMLDivElement>(null)
  const handle = useRef<Handle | null>(null)
  const spinRef = useRef(spin)
  spinRef.current = spin
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const [error, setError] = useState('')
  const sourceKey = source.kind === 'blob' ? `blob:${source.name}:${source.data.size}` : source.kind === 'url' ? source.url : 'demo'

  useEffect(() => {
    const el = host.current
    if (!el) return
    let disposed = false
    let frame = 0
    let cleanup = () => {}
    setState('loading')
    setError('')

    ;(async () => {
      const THREE = await import('three')
      const { OrbitControls } = await import('three/examples/jsm/controls/OrbitControls.js')
      if (disposed) return

      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
      renderer.outputColorSpace = THREE.SRGBColorSpace
      el.appendChild(renderer.domElement)
      const scene = new THREE.Scene()
      const camera = new THREE.PerspectiveCamera(35, 1, 0.01, 100_000)
      scene.add(new THREE.HemisphereLight(0xffffff, 0x444455, 1.6))
      const key = new THREE.DirectionalLight(0xffffff, 1.8)
      key.position.set(3, 5, 4)
      scene.add(key)
      const fill = new THREE.DirectionalLight(0xffffff, 0.7)
      fill.position.set(-4, 2, -3)
      scene.add(fill)

      const controls = new OrbitControls(camera, renderer.domElement)
      controls.enableDamping = true
      controls.enablePan = false
      controls.autoRotateSpeed = 1.2

      const material = () => new THREE.MeshStandardMaterial({ color, metalness: 0.15, roughness: 0.55 })
      const model = await loadModel(THREE, source, material)
      if (disposed) {
        renderer.dispose()
        return
      }
      scene.add(model)

      // Center the model and back the camera off until it fits.
      const fit = () => {
        const box = new THREE.Box3().setFromObject(model)
        const size = box.getSize(new THREE.Vector3())
        const center = box.getCenter(new THREE.Vector3())
        model.position.sub(center)
        // The bounding sphere fits the model from every angle as it turns.
        const radius = size.length() / 2 || 1
        const dist = radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.1
        camera.position.set(dist * 0.75, dist * 0.45, dist * 0.75)
        camera.near = dist / 100
        camera.far = dist * 100
        camera.updateProjectionMatrix()
        controls.target.set(0, 0, 0)
        controls.minDistance = radius * 0.6
        controls.maxDistance = dist * 4
        controls.update()
      }
      fit()
      handle.current = { controls, model, camera, fit }
      controls.autoRotate = spinRef.current

      const resize = () => {
        const w = el.clientWidth || 1
        const h = el.clientHeight || 1
        renderer.setSize(w, h, false)
        camera.aspect = w / h
        camera.updateProjectionMatrix()
      }
      resize()
      const ro = new ResizeObserver(resize)
      ro.observe(el)

      const loop = () => {
        frame = requestAnimationFrame(loop)
        // Skip drawing while this page of the display is hidden.
        if (el.offsetParent === null) return
        controls.update()
        renderer.render(scene, camera)
      }
      loop()
      setState('ready')

      cleanup = () => {
        cancelAnimationFrame(frame)
        ro.disconnect()
        controls.dispose()
        model.traverse((o: any) => {
          o.geometry?.dispose?.()
          for (const m of [o.material].flat()) m?.dispose?.()
        })
        renderer.dispose()
        renderer.domElement.remove()
        handle.current = null
      }
    })().catch(err => {
      if (disposed) return
      setState('error')
      setError(err instanceof Error ? err.message : 'This file could not be read.')
    })

    return () => {
      disposed = true
      cleanup()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceKey, color])

  // Spin can change without reloading the model.
  useEffect(() => {
    if (handle.current) handle.current.controls.autoRotate = spin
  }, [spin])

  // Arrow keys turn the model, + and - zoom, 0 resets the view.
  const onKey = (e: KeyboardEvent) => {
    const h = handle.current
    if (!h) return
    const step = Math.PI / 12
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') h.model.rotation.y += e.key === 'ArrowLeft' ? -step : step
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') h.model.rotation.x += e.key === 'ArrowUp' ? -step : step
    else if (e.key === '+' || e.key === '=' || e.key === '-') h.camera.position.multiplyScalar(e.key === '-' ? 1.15 : 0.87)
    else if (e.key === '0') {
      h.model.rotation.set(h.model.userData.baseRx ?? 0, 0, 0)
      h.fit()
    } else return
    e.preventDefault()
  }

  return (
    <div
      ref={host}
      className="robot-view"
      role="img"
      aria-label={label}
      tabIndex={0}
      onKeyDown={onKey}
    >
      {state === 'loading' ? <p className="robot-msg">{tr('Loading the robot model…')}</p> : null}
      {state === 'error' ? <p className="robot-msg notice error" role="alert">{tr('Couldn’t show this model: {error}', { error })}</p> : null}
    </div>
  )
}

async function loadModel(THREE: typeof import('three'), source: CadSource, material: () => import('three').Material) {
  if (source.kind === 'demo') return demoRobot(THREE, material)
  const buffer = source.kind === 'blob'
    ? await source.data.arrayBuffer()
    : await fetch(source.url).then(r => {
      if (!r.ok) throw new Error(`the link answered ${r.status}`)
      return r.arrayBuffer()
    })
  let model: import('three').Object3D
  // CAD tools export Z-up; three.js is Y-up. glTF is already Y-up.
  let zUp = true
  switch (source.format) {
    case 'glb':
    case 'gltf': {
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
      model = (await new GLTFLoader().parseAsync(buffer, '')).scene
      zUp = false
      break
    }
    case 'stl': {
      const { STLLoader } = await import('three/examples/jsm/loaders/STLLoader.js')
      const geometry = new STLLoader().parse(buffer)
      geometry.computeVertexNormals()
      model = new THREE.Mesh(geometry, material())
      break
    }
    case 'obj': {
      const { OBJLoader } = await import('three/examples/jsm/loaders/OBJLoader.js')
      model = new OBJLoader().parse(new TextDecoder().decode(buffer))
      // Without an .mtl file every part is plain white: use the team color.
      model.traverse((o: any) => { if (o.isMesh) o.material = material() })
      break
    }
    case '3mf': {
      const { ThreeMFLoader } = await import('three/examples/jsm/loaders/3MFLoader.js')
      model = new ThreeMFLoader().parse(buffer)
      break
    }
  }
  const group = new THREE.Group()
  group.add(model)
  if (zUp) {
    group.rotation.x = -Math.PI / 2
    group.userData.baseRx = -Math.PI / 2
  }
  return group
}

/** A blocky stand-in robot for the demo. */
function demoRobot(THREE: typeof import('three'), material: () => import('three').Material) {
  const g = new THREE.Group()
  const dark = new THREE.MeshStandardMaterial({ color: '#2b2f36', metalness: 0.4, roughness: 0.5 })
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, m: import('three').Material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)
    mesh.position.set(x, y, z)
    g.add(mesh)
  }
  box(4.2, 0.5, 4.2, 0, 0.6, 0, material())
  for (const [x, z] of [[-1.9, -1.9], [1.9, -1.9], [-1.9, 1.9], [1.9, 1.9]]) {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.35, 24), dark)
    wheel.rotation.z = Math.PI / 2
    wheel.position.set(x, 0.55, z)
    g.add(wheel)
  }
  box(0.3, 3.2, 0.3, -0.9, 2.4, -1.2, dark)
  box(0.3, 3.2, 0.3, 0.9, 2.4, -1.2, dark)
  box(2.2, 0.3, 1.6, 0, 3.6, -0.6, material())
  box(2.6, 0.25, 0.9, 0, 0.95, 2.0, dark)
  return g
}
