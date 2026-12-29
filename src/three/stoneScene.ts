import {
    AmbientLight, BoxGeometry, BufferGeometry, CanvasTexture, CircleGeometry, CylinderGeometry, DirectionalLight, ExtrudeGeometry, Float32BufferAttribute,
    Group, HemisphereLight, InstancedMesh, LatheGeometry, Material, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Object3D, PCFSoftShadowMap,
    Path, PerspectiveCamera, PlaneGeometry, RepeatWrapping, Scene, ShadowMaterial, Shape, SphereGeometry, SRGBColorSpace, Texture, Vector2, WebGLRenderer,
} from 'three'
import gsap from 'gsap'
import cardPatternUrl from '@/assets/images/card_background.png'
import logoUrl from '@/assets/images/logo.png'
import { CARD_RATIO, HUB_HEIGHT, PERSPECTIVE, RECESS_DEPTH, SLOT_GAP, SLOT_HEIGHT, SLOT_Y, STONE_RADIUS, STONE_TILT, type StoneLayout } from '@/utils/stoneLayout'

export type StoneSeat = { id: string; name: string }
type SceneLayout = StoneLayout & { people: StoneSeat[]; cards: number; cardWidth: number }
type Playable = { group: Group; seat: number }

export const CANVAS_UNITS = 1120
const THICKNESS = 62
const CARD_THICKNESS = 3
const RECESS_PADDING = 4
const UNDER_HUB = 7
const RAD = Math.PI / 180

const COLORS = { stone: '#9184b6', body: '#5f5287', floor: '#483a6c', hub: '#a99bcb', metal: '#3b3252', dark: '#0c0616', bolt: '#d8c9ff' }

const roundedRect = <T extends Path>(path: T, x: number, y: number, width: number, height: number, r: number): T => {
    path.moveTo(x + r, y)
    path.lineTo(x + width - r, y)
    path.quadraticCurveTo(x + width, y, x + width, y + r)
    path.lineTo(x + width, y + height - r)
    path.quadraticCurveTo(x + width, y + height, x + width - r, y + height)
    path.lineTo(x + r, y + height)
    path.quadraticCurveTo(x, y + height, x, y + height - r)
    path.lineTo(x, y + r)
    path.quadraticCurveTo(x, y, x + r, y)
    return path
}

const turned = (points: Vector2[], angle: number, distance: number) => {
    const a = angle * RAD
    return points.map(({ x, y }) => new Vector2(x, y - distance).rotateAround(new Vector2(), -a))
}

const slab = (shape: Shape, height: number, bevel: number, curveSegments = 12) => {
    const geometry = new ExtrudeGeometry(shape, {
        depth: height - 2 * bevel, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 3, curveSegments,
    })
    geometry.translate(0, 0, bevel)
    return geometry
}

const flatUv = (geometry: BufferGeometry, size = 360) => {
    const position = geometry.getAttribute('position')
    const uv = new Float32Array(position.count * 2)
    for (let i = 0; i < position.count; i += 1) {
        uv[i * 2] = position.getX(i) / size
        uv[i * 2 + 1] = (position.getY(i) + position.getZ(i)) / size
    }
    geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
    return geometry
}

const paint = (width: number, height: number, draw: (context: CanvasRenderingContext2D) => void) => {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    draw(canvas.getContext('2d')!)
    const texture = new CanvasTexture(canvas)
    texture.anisotropy = 8
    return texture
}

const stoneTexture = () => {
    const size = 512
    const texture = paint(size, size, (context) => {
        context.fillStyle = '#e4e4e4'
        context.fillRect(0, 0, size, size)
        const wrapped = (x: number, y: number, r: number, color: string) => {
            for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
                if (x + dx + r < 0 || x + dx - r > size || y + dy + r < 0 || y + dy - r > size) continue
                const gradient = context.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r)
                gradient.addColorStop(0, color)
                gradient.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'))
                context.fillStyle = gradient
                context.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r)
            }
        }
        const random = gsap.utils.random
        for (let i = 0; i < 90; i += 1) wrapped(random(0, size), random(0, size), random(30, 90), i % 2 ? 'rgba(255,255,255,0.22)' : 'rgba(80,80,100,0.24)')
        for (let i = 0; i < 2600; i += 1) wrapped(random(0, size), random(0, size), random(0.8, 2.6), i % 3 ? 'rgba(70,65,85,0.5)' : 'rgba(255,255,255,0.8)')
    })
    texture.wrapS = texture.wrapT = RepeatWrapping
    return texture
}

const nameTexture = (name: string) => paint(256, 128, (context) => {
    let size = 46
    const font = () => { context.font = `900 ${size}px sans-serif` }
    font()
    while (size > 24 && context.measureText(name).width > 240) { size -= 2; font() }
    let text = name
    while (text.length > 1 && context.measureText(`${text}…`).width > 240) text = text.slice(0, -1)
    if (text !== name && context.measureText(name).width > 240) text += '…'
    else text = name
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillStyle = 'rgba(10,4,24,0.75)'
    context.fillText(text, 128, 62)
    context.fillStyle = 'rgba(224,212,255,0.85)'
    context.fillText(text, 128, 65)
})

const loadImage = (url: string) => new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = reject
    image.src = url
})

const cardTexture = async () => {
    const [pattern, logo] = await Promise.all([loadImage(cardPatternUrl), loadImage(logoUrl)])
    const texture = paint(384, 640, (context) => {
        context.fillStyle = '#fff'
        context.fillRect(0, 0, 384, 640)
        context.drawImage(pattern, 0, 0, 384, (384 * pattern.height) / pattern.width)
        context.strokeStyle = '#141414'
        context.lineWidth = 22
        context.beginPath()
        context.roundRect(0, 0, 384, 640, 34)
        context.stroke()
        const height = (290 * logo.height) / logo.width
        context.drawImage(logo, 47, 320 - height / 2, 290, height)
    })
    texture.colorSpace = SRGBColorSpace
    return texture
}

/** Draws in the same space as the CSS around it: same tilt, same perspective, y pointing up instead of down. */
export async function createStoneScene(canvas: HTMLCanvasElement) {
    const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true })
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = PCFSoftShadowMap

    const scene = new Scene()
    const camera = new PerspectiveCamera((2 * Math.atan(CANVAS_UNITS / 2 / PERSPECTIVE)) / RAD, 1, 500, 5000)
    camera.position.z = PERSPECTIVE

    const sun = new DirectionalLight('#fff3df', 2.5)
    sun.position.set(-420, 900, 760)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    sun.shadow.radius = 5
    sun.shadow.bias = -0.0006
    sun.shadow.normalBias = 1.2
    Object.assign(sun.shadow.camera, { left: -620, right: 620, top: 620, bottom: -620, near: 200, far: 2400 })
    const glow = new DirectionalLight('#c77dff', 0.8)
    glow.position.set(700, -100, 500)
    scene.add(sun, glow, new HemisphereLight('#efe6ff', '#4b2a86', 1.1), new AmbientLight('#ffffff', 0.25))

    const plane = new Group()
    plane.rotation.x = -STONE_TILT * RAD
    const rotor = new Group()
    const hub = new Group()
    plane.add(rotor, hub)
    scene.add(plane)

    const texture = stoneTexture()
    const stone = (color: string) => new MeshStandardMaterial({ color, map: texture, bumpMap: texture, bumpScale: 3, roughness: 0.88 })
    const materials = {
        stone: stone(COLORS.stone), body: stone(COLORS.body), floor: stone(COLORS.floor), hub: stone(COLORS.hub),
        metal: new MeshStandardMaterial({ color: COLORS.metal, roughness: 0.42, metalness: 0.35 }),
        dark: new MeshStandardMaterial({ color: COLORS.dark, roughness: 1 }),
        bolt: new MeshStandardMaterial({ color: COLORS.bolt, roughness: 0.35, metalness: 0.4 }),
        lamp: new MeshStandardMaterial({ color: '#4a3a12', emissive: '#facc15', emissiveIntensity: 0 }),
        ghost: new MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
        cardEdge: new MeshStandardMaterial({ color: '#1a1a1a', roughness: 0.8 }),
        card: new MeshStandardMaterial({ map: await cardTexture(), roughness: 0.7 }),
    }

    const ground = new Mesh(new PlaneGeometry(1500, 1500), new ShadowMaterial({ opacity: 0.45 }))
    ground.position.z = -THICKNESS - 14
    ground.receiveShadow = true
    plane.add(ground)

    let frame = 0
    let disposed = false
    const invalidate = () => {
        if (frame || disposed) return
        frame = requestAnimationFrame(() => {
            frame = 0
            renderer.render(scene, camera)
        })
    }

    const solid = (parent: Object3D, geometry: BufferGeometry, material: Material | Material[], z = 0, y = 0, x = 0) => {
        const mesh = new Mesh(geometry, material)
        mesh.position.set(x, y, z)
        mesh.castShadow = mesh.receiveShadow = true
        parent.add(mesh)
        return mesh
    }

    const clear = (group: Group) => {
        group.traverse((item) => {
            if (!(item instanceof Mesh)) return
            item.geometry.dispose()
            if (item.userData.ownMaterial) {
                const material = item.material as MeshBasicMaterial
                material.map?.dispose()
                material.dispose()
            }
        })
        group.clear()
    }

    let layout: SceneLayout | null = null
    let shadowCard: Mesh | null = null
    let rollers: Mesh[] = []
    const played = new Map<string, Playable>()

    const buildRotor = ({ seats, grooves, hubRadius, people, cards }: SceneLayout) => {
        const top = new Shape().absarc(0, 0, STONE_RADIUS - 4, 0, Math.PI * 2)
        seats.forEach(({ angle, distance, cardWidth }) => {
            const height = cardWidth / CARD_RATIO
            const setWidth = cards * cardWidth + (cards - 1) * SLOT_GAP
            for (let i = 0; i < cards; i += 1) {
                const x = -setWidth / 2 + i * (cardWidth + SLOT_GAP) - RECESS_PADDING
                const outline = roundedRect(new Path(), x, -height / 2 - RECESS_PADDING, cardWidth + 2 * RECESS_PADDING, height + 2 * RECESS_PADDING, 11)
                top.holes.push(new Path(turned(outline.getPoints(6), angle, distance)))
            }
        })
        const inner = hubRadius + 16
        const outer = STONE_RADIUS - 24
        grooves.forEach((angle) => {
            const outline = [[-2, inner], [2, inner], [3.4, outer], [0, outer + 5], [-3.4, outer]].map(([x, r]) => new Vector2(x, -r))
            top.holes.push(new Path(turned(outline, angle, 0)))
        })
        solid(rotor, flatUv(slab(top, RECESS_DEPTH, 2, 96)), materials.stone, -RECESS_DEPTH)

        const side = [[0, -THICKNESS], [STONE_RADIUS - 16, -THICKNESS], [STONE_RADIUS - 5, -THICKNESS + 9], [STONE_RADIUS - 5, -THICKNESS + 20], [STONE_RADIUS - 10, -THICKNESS + 24],
            [STONE_RADIUS - 10, -THICKNESS + 28], [STONE_RADIUS, -THICKNESS + 32], [STONE_RADIUS, -7], [STONE_RADIUS - 3, -2], [STONE_RADIUS - 7, 0.5], [STONE_RADIUS - 11, -1], [STONE_RADIUS - 12, -RECESS_DEPTH]]
        const body = new LatheGeometry(side.map(([r, z]) => new Vector2(r, z)), 128)
        body.rotateX(Math.PI / 2)
        solid(rotor, flatUv(body), materials.body)
        solid(rotor, flatUv(new CircleGeometry(STONE_RADIUS - 8, 96)), materials.floor, -RECESS_DEPTH - 0.4)

        seats.forEach(({ angle, distance, cardWidth }, i) => {
            const holder = new Group()
            holder.rotation.z = -angle * RAD
            const label = new Mesh(new PlaneGeometry(cardWidth * 0.94, cardWidth * 0.47), new MeshBasicMaterial({ map: nameTexture(people[i].name), transparent: true, depthWrite: false }))
            label.userData.ownMaterial = true
            label.position.set(-((cards - 1) * (cardWidth + SLOT_GAP)) / 2, -distance, -RECESS_DEPTH + 0.6)
            if (Math.abs(angle) > 90) label.rotation.z = Math.PI
            label.visible = people[i].name !== ''
            holder.add(label)
            rotor.add(holder)
        })
    }

    const buildHub = ({ hubRadius, cardWidth }: SceneLayout) => {
        const circle = (r: number) => new Shape().absarc(0, 0, r, 0, Math.PI * 2)
        const base = new CylinderGeometry(hubRadius - 10, hubRadius - 10, UNDER_HUB, 64)
        base.rotateX(Math.PI / 2)
        solid(hub, base, materials.dark, UNDER_HUB / 2)
        solid(hub, flatUv(slab(circle(hubRadius), 15, 3, 96)), materials.body, UNDER_HUB)
        solid(hub, flatUv(slab(circle(hubRadius - 9), HUB_HEIGHT - UNDER_HUB - 15, 2.5, 96)), materials.hub, UNDER_HUB + 15)

        const count = 28
        const teeth = new InstancedMesh(flatUv(slab(roundedRect(new Shape(), -7, -6, 14, 14, 3), 12, 1.5)), materials.body, count)
        const place = new Object3D()
        for (let i = 0; i < count; i += 1) {
            const angle = (i / count) * Math.PI * 2
            place.position.set(Math.sin(angle) * (hubRadius + 1), Math.cos(angle) * (hubRadius + 1), UNDER_HUB + 1.5)
            place.rotation.z = -angle
            place.updateMatrix()
            teeth.setMatrixAt(i, new Matrix4().copy(place.matrix))
        }
        teeth.castShadow = teeth.receiveShadow = true
        hub.add(teeth)

        const slot = cardWidth + 10
        const width = slot + 26
        const back = 24
        const front = 42
        const depth = back + front
        const y = -SLOT_Y
        const housing = roundedRect(new Shape(), -width / 2, -front, width, depth, 12)
        housing.holes.push(roundedRect(new Path(), -slot / 2, -14, slot, 25, 5))
        const vents = Math.floor((width / 2 - 34) / 9)
        for (let i = 0; i < vents; i += 1) for (const side of [-1, 1]) {
            housing.holes.push(roundedRect(new Path(), side * (18 + i * 9) - 2, -front + 8, 4, 13, 1.9))
        }
        solid(hub, slab(roundedRect(new Shape(), -width / 2 - 5, -front - 5, width + 10, depth + 10, 15), 5, 1.5), materials.bolt, HUB_HEIGHT - 1, y)
        solid(hub, slab(housing, SLOT_HEIGHT - HUB_HEIGHT - 3, 2.5), materials.metal, HUB_HEIGHT + 3, y)
        solid(hub, new PlaneGeometry(width - 10, depth - 10), materials.dark, HUB_HEIGHT + 4.2, y - (front - back) / 2)

        rollers = [-8.5, 5.5].map((offset) => {
            const roller = new CylinderGeometry(5, 5, slot - 4, 10)
            roller.rotateZ(Math.PI / 2)
            const mesh = solid(hub, roller, new MeshStandardMaterial({ color: '#7b6ba6', roughness: 0.6, flatShading: true }), SLOT_HEIGHT - 3, y + offset)
            mesh.userData.ownMaterial = true
            return mesh
        })
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
            const bolt = new CylinderGeometry(4, 4.4, 4, 6)
            bolt.rotateX(Math.PI / 2)
            solid(hub, bolt, materials.bolt, SLOT_HEIGHT + 1.5, y + (sy > 0 ? back - 8 : -front + 8), sx * (width / 2 - 9))
        }
        solid(hub, new SphereGeometry(4.2, 16, 12), materials.lamp, SLOT_HEIGHT, y - front + 14)
        for (const side of [-1, 1]) {
            const rail = new Group()
            rail.position.set(side * (slot / 2 + 3), y, SLOT_HEIGHT - 4)
            rail.rotation.x = STONE_TILT * RAD
            hub.add(rail)
            solid(rail, new BoxGeometry(7, 58, 9).translate(0, 29, 0), materials.metal)
            solid(rail, new BoxGeometry(9, 6, 11).translate(0, 58, 0), materials.bolt)
        }

        const height = cardWidth * 1.5
        shadowCard = new Mesh(new BoxGeometry(cardWidth, height, 2).translate(0, height / 2, 0), materials.ghost)
        shadowCard.position.set(0, y, SLOT_HEIGHT)
        shadowCard.rotation.x = STONE_TILT * RAD
        shadowCard.castShadow = true
        hub.add(shadowCard)
    }

    const cardGeometry = (width: number) => {
        const height = width / CARD_RATIO
        const geometry = slab(roundedRect(new Shape(), -width / 2, -height / 2, width, height, width * 0.07), CARD_THICKNESS, 0.6)
        const position = geometry.getAttribute('position')
        const uv = new Float32Array(position.count * 2)
        for (let i = 0; i < position.count; i += 1) {
            uv[i * 2] = position.getX(i) / width + 0.5
            uv[i * 2 + 1] = position.getY(i) / height + 0.5
        }
        geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2))
        return geometry
    }

    const REST = -RECESS_DEPTH + 0.5

    const addPlayed = (id: string, count: number, animate: boolean) => {
        if (!layout) return
        const seat = layout.people.findIndex((person) => person.id === id)
        if (seat < 0) return
        const { angle, distance, cardWidth } = layout.seats[seat]
        const holder = new Group()
        holder.rotation.z = -angle * RAD
        const group = new Group()
        group.position.set(0, -distance, REST)
        holder.add(group)
        for (let i = 0; i < count; i += 1) {
            const card = solid(group, cardGeometry(cardWidth), [materials.card, materials.cardEdge], 0, 0, (i - (count - 1) / 2) * (cardWidth + SLOT_GAP))
            card.rotation.z = gsap.utils.random(-1.4, 1.4) * RAD
            if (!animate) continue
            const at = i * 0.12
            gsap.from(card.rotation, { z: gsap.utils.random(-40, 40) * RAD, x: gsap.utils.random(-35, 35) * RAD, y: gsap.utils.random(-35, 35) * RAD, duration: 0.5, delay: at, ease: 'power2.out', onUpdate: invalidate })
            gsap.from(card.position, { z: 420, y: -120, duration: 0.7, delay: at, ease: 'bounce.out', onUpdate: invalidate })
            gsap.from(card.scale, { x: 0.01, y: 0.01, duration: 0.18, delay: at, onUpdate: invalidate })
        }
        rotor.add(holder)
        played.set(id, { group, seat })
    }

    const stopTweens = (group: Group) => group.traverse((item) => gsap.killTweensOf([item.position, item.rotation, item.scale]))

    const removePlayed = (id: string, animate: boolean) => {
        const entry = played.get(id)
        if (!entry) return
        played.delete(id)
        stopTweens(entry.group)
        const holder = entry.group.parent as Group
        const remove = () => {
            clear(holder)
            holder.removeFromParent()
            invalidate()
        }
        if (!animate) return remove()
        gsap.to(entry.group.position, { z: 400, duration: 0.35, ease: 'power2.in', onUpdate: invalidate })
        gsap.to(entry.group.scale, { x: 0.01, y: 0.01, duration: 0.15, delay: 0.22, onComplete: remove })
    }

    const setPlayed = (next: Map<string, number>, animate: boolean) => {
        for (const id of [...played.keys()]) if (!next.has(id)) removePlayed(id, animate)
        next.forEach((count, id) => { if (!played.has(id)) addPlayed(id, count, animate) })
        invalidate()
    }

    const setLayout = (next: SceneLayout) => {
        const counts = new Map([...played].map(([id, { group }]) => [id, group.children.length]))
        for (const id of counts.keys()) removePlayed(id, false)
        clear(rotor)
        clear(hub)
        layout = next
        buildRotor(next)
        buildHub(next)
        setPlayed(counts, false)
    }

    const grind = (seconds: number) => {
        const tl = gsap.timeline({ onUpdate: invalidate })
            .fromTo(rotor.rotation, { z: 0 }, { z: -Math.PI * 2, duration: seconds, ease: 'power1.inOut' }, 0)
        played.forEach(({ group }) => {
            stopTweens(group)
            const start = 0.9 + gsap.utils.random(0, 0.5)
            const slide = seconds - 2
            tl.to(group.position, { z: 1.5, duration: 0.35, ease: 'power1.out' }, start)
                .to(group.position, { y: -30, duration: slide, ease: 'power1.inOut' }, start + 0.3)
                .to(group.rotation, { z: gsap.utils.random(-14, 14) * RAD, duration: slide, ease: 'sine.inOut' }, start + 0.3)
                .to(group.scale, { x: 0.55, y: 0.55, duration: slide, ease: 'power2.in' }, start + 0.3)
        })
        return tl
    }

    const reset = () => {
        gsap.killTweensOf(rotor.rotation)
        rotor.rotation.z = 0
        invalidate()
    }

    const setPrinted = (progress: number, busy: boolean) => {
        if (shadowCard) {
            shadowCard.visible = progress > 0.01
            shadowCard.scale.y = Math.max(0.01, progress)
        }
        rollers.forEach((roller, i) => { roller.rotation.x = progress * 14 * (i ? 1 : -1) })
        materials.lamp.emissiveIntensity = busy ? 1 + Math.sin(progress * 60) : 0
        invalidate()
    }

    const nudge = (id: string, strength = 1) => {
        const entry = played.get(id)
        if (!entry) return
        gsap.killTweensOf(entry.group.position, 'z')
        gsap.timeline({ onUpdate: invalidate })
            .to(entry.group.position, { z: REST + 22 * strength, duration: 0.12, ease: 'power2.out' })
            .to(entry.group.position, { z: REST, duration: 0.16, ease: 'power2.in' })
    }

    const resize = (unit: number) => {
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
        renderer.setSize(CANVAS_UNITS * unit, CANVAS_UNITS * unit, false)
        invalidate()
    }

    const dispose = () => {
        disposed = true
        cancelAnimationFrame(frame)
        played.forEach(({ group }) => stopTweens(group))
        gsap.killTweensOf(rotor.rotation)
        clear(rotor)
        clear(hub)
        ground.geometry.dispose()
        ground.material.dispose()
        Object.values(materials).forEach((material) => {
            const map = (material as MeshStandardMaterial).map as Texture | null
            map?.dispose()
            material.dispose()
        })
        renderer.dispose()
    }

    return { setLayout, setPlayed, grind, reset, setPrinted, nudge, resize, dispose }
}

export type StoneScene = Awaited<ReturnType<typeof createStoneScene>>
