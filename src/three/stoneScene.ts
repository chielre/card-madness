import {
    AmbientLight, BackSide, BoxGeometry, BufferGeometry, CanvasTexture, CircleGeometry, DataTexture, DirectionalLight, ExtrudeGeometry, Float32BufferAttribute,
    Group, InstancedMesh, LatheGeometry, Material, Mesh, MeshBasicMaterial, MeshToonMaterial, NearestFilter, Object3D,
    Path, PerspectiveCamera, PlaneGeometry, RedFormat, Scene, Shape, ShapeGeometry, SRGBColorSpace, Texture, Vector2, WebGLRenderer,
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
const OUTLINE = 4
const MAX_PIXEL_RATIO = 1.5
const RAD = Math.PI / 180

const COLORS = { stone: '#a698cc', side: '#8576b3', floor: '#4b3d72', hub: '#b9acdb', crack: '#6c5d99', shine: '#c9beea', slit: '#120a22' }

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
        depth: height - 2 * bevel, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 1, curveSegments,
    })
    geometry.translate(0, 0, bevel)
    return geometry
}

// Stretches one drawing over the whole top of a round stone.
const topUv = (geometry: BufferGeometry, radius: number) => {
    const position = geometry.getAttribute('position')
    const uv = new Float32Array(position.count * 2)
    for (let i = 0; i < position.count; i += 1) {
        uv[i * 2] = position.getX(i) / (2 * radius) + 0.5
        uv[i * 2 + 1] = position.getY(i) / (2 * radius) + 0.5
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

const stoneDrawing = (color: string, details: number) => {
    const size = 1024
    const texture = paint(size, size, (context) => {
        const random = gsap.utils.random
        const half = size / 2
        context.fillStyle = color
        context.fillRect(0, 0, size, size)
        context.strokeStyle = COLORS.shine
        context.lineWidth = 9
        context.beginPath()
        context.arc(half, half, half * 0.95, 0, Math.PI * 2)
        context.stroke()
        context.lineCap = context.lineJoin = 'round'
        for (let i = 0; i < details; i += 1) {
            const angle = ((i + random(0.1, 0.9)) / details) * Math.PI * 2
            const distance = half * random(0.4, 0.92)
            context.save()
            context.translate(half + Math.cos(angle) * distance, half + Math.sin(angle) * distance)
            context.rotate(random(0, Math.PI * 2))
            if (i % 3) {
                const r = random(4, 10)
                context.fillStyle = COLORS.crack
                context.beginPath()
                context.ellipse(0, 0, r, r * 0.65, 0, 0, Math.PI * 2)
                context.ellipse(r * 2.4, r * 0.8, r * 0.45, r * 0.35, 0, 0, Math.PI * 2)
                context.fill()
            } else {
                context.strokeStyle = COLORS.crack
                context.lineWidth = 6
                context.beginPath()
                context.moveTo(-34, 0)
                context.lineTo(-12, random(6, 14))
                context.lineTo(8, random(-12, -4))
                context.lineTo(34, random(0, 10))
                context.moveTo(8, -8)
                context.lineTo(16, -28)
                context.stroke()
            }
            context.restore()
        }
    })
    texture.colorSpace = SRGBColorSpace
    return texture
}

const toonSteps = () => {
    const texture = new DataTexture(new Uint8Array([120, 175, 255]), 3, 1, RedFormat)
    texture.minFilter = texture.magFilter = NearestFilter
    texture.needsUpdate = true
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

    const scene = new Scene()
    const camera = new PerspectiveCamera((2 * Math.atan(CANVAS_UNITS / 2 / PERSPECTIVE)) / RAD, 1, 500, 5000)
    camera.position.z = PERSPECTIVE

    const sun = new DirectionalLight('#ffffff', Math.PI * 0.85)
    sun.position.set(-500, 700, 800)
    scene.add(sun, new AmbientLight('#ffffff', Math.PI * 0.15))

    const plane = new Group()
    plane.rotation.x = -STONE_TILT * RAD
    const rotor = new Group()
    const hub = new Group()
    plane.add(rotor, hub)
    scene.add(plane)

    const steps = toonSteps()
    const materials = {
        stone: new MeshBasicMaterial({ map: stoneDrawing(COLORS.stone, 34) }),
        hub: new MeshBasicMaterial({ map: stoneDrawing(COLORS.hub, 9) }),
        block: new MeshBasicMaterial({ color: COLORS.hub }),
        side: new MeshToonMaterial({ color: COLORS.side, gradientMap: steps }),
        floor: new MeshBasicMaterial({ color: COLORS.floor }),
        crack: new MeshBasicMaterial({ color: COLORS.crack }),
        slit: new MeshBasicMaterial({ color: COLORS.slit }),
        line: new MeshBasicMaterial({ color: '#000000' }),
        outline: new MeshBasicMaterial({ color: '#000000', side: BackSide }),
        shade: new MeshBasicMaterial({ color: '#12021f', transparent: true, opacity: 0.4 }),
        card: new MeshBasicMaterial({ map: await cardTexture() }),
    }

    const ground = new Mesh(new CircleGeometry(STONE_RADIUS + 4, 64), materials.shade)
    ground.position.set(0, -26, -THICKNESS - 14)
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
    const played = new Map<string, Playable>()

    const buildRotor = ({ seats, grooves, hubRadius, people, cards }: SceneLayout) => {
        const top = new Shape().absarc(0, 0, STONE_RADIUS, 0, Math.PI * 2)
        const lines: Shape[] = []
        seats.forEach(({ angle, distance, cardWidth }) => {
            const height = cardWidth / CARD_RATIO
            const setWidth = cards * cardWidth + (cards - 1) * SLOT_GAP
            for (let i = 0; i < cards; i += 1) {
                const x = -setWidth / 2 + i * (cardWidth + SLOT_GAP)
                const recess = (padding: number) => turned(
                    roundedRect(new Path(), x - padding, -height / 2 - padding, cardWidth + 2 * padding, height + 2 * padding, 8 + padding).getPoints(5), angle, distance)
                top.holes.push(new Path(recess(RECESS_PADDING)))
                const border = new Shape(recess(RECESS_PADDING + 3))
                border.holes.push(new Path(recess(RECESS_PADDING)))
                lines.push(border)
            }
        })
        solid(rotor, topUv(slab(top, RECESS_DEPTH, 2.5, 48), STONE_RADIUS), [materials.stone, materials.side], -RECESS_DEPTH)
        solid(rotor, new ShapeGeometry(lines), materials.line, 0.4)

        const inner = hubRadius + 18
        const outer = STONE_RADIUS - 30
        const groove = [[-2.5, inner], [0, inner - 3], [2.5, inner], [4, outer], [0, outer + 5], [-4, outer]].map(([x, r]) => new Vector2(x, -r))
        solid(rotor, new ShapeGeometry(grooves.map((angle) => new Shape(turned(groove, angle, 0)))), materials.crack, 0.4)

        const lathe = (points: number[][], material: Material) => {
            const geometry = new LatheGeometry(points.map(([r, z]) => new Vector2(r, z)), 64)
            geometry.rotateX(Math.PI / 2)
            solid(rotor, geometry, material)
        }
        lathe([[0, -THICKNESS], [STONE_RADIUS - 12, -THICKNESS], [STONE_RADIUS - 6, -THICKNESS + 8], [STONE_RADIUS, -THICKNESS + 24], [STONE_RADIUS, -RECESS_DEPTH + 4]], materials.side)
        lathe([[0, -THICKNESS - OUTLINE], [STONE_RADIUS - 10, -THICKNESS - OUTLINE], [STONE_RADIUS + OUTLINE, -THICKNESS + 22], [STONE_RADIUS + OUTLINE, -2], [STONE_RADIUS - 6, 1]], materials.outline)
        solid(rotor, new CircleGeometry(STONE_RADIUS - 8, 48), materials.floor, -RECESS_DEPTH - 0.4)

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

    const outlined = (parent: Object3D, shape: (grow: number) => Shape, height: number, z: number, materialsOf: Material[], y = 0, x = 0, curveSegments = 12) => {
        solid(parent, slab(shape(0), height, 2.5, curveSegments), materialsOf, z, y, x)
        const shell = new ExtrudeGeometry(shape(OUTLINE), { depth: height + OUTLINE / 2, bevelEnabled: false, curveSegments })
        solid(parent, shell, materials.outline, z + 0.5, y, x)
    }

    const buildHub = ({ hubRadius, cardWidth }: SceneLayout) => {
        const circle = (r: number) => (grow: number) => new Shape().absarc(0, 0, r + grow, 0, Math.PI * 2)
        const box = (width: number, from: number, to: number, r: number) => (grow: number) =>
            roundedRect(new Shape(), -width / 2 - grow, from - grow, width + 2 * grow, to - from + 2 * grow, r + grow)

        const count = 18
        const tooth = box(26, -8, 10, 5)
        const teeth = [
            new InstancedMesh(slab(tooth(0), 14, 2.5, 3), [materials.block, materials.side], count),
            new InstancedMesh(new ExtrudeGeometry(tooth(OUTLINE), { depth: 16, bevelEnabled: false, curveSegments: 3 }), materials.outline, count),
        ]
        const place = new Object3D()
        for (let i = 0; i < count; i += 1) {
            const angle = (i / count) * Math.PI * 2
            place.position.set(Math.sin(angle) * hubRadius, Math.cos(angle) * hubRadius, UNDER_HUB)
            place.rotation.z = -angle
            place.updateMatrix()
            teeth.forEach((mesh) => mesh.setMatrixAt(i, place.matrix))
        }
        hub.add(...teeth)

        solid(hub, new CircleGeometry(hubRadius + 2, 48), materials.line, UNDER_HUB - 1)
        outlined(hub, circle(hubRadius - 2), HUB_HEIGHT - UNDER_HUB, UNDER_HUB, [materials.block, materials.side], 0, 0, 48)
        solid(hub, topUv(new CircleGeometry(hubRadius - 8, 48), hubRadius - 8), materials.hub, HUB_HEIGHT + 0.3)

        const y = -SLOT_Y
        const slot = cardWidth + 10
        const width = slot + 34
        const front = 38
        const back = 22
        outlined(hub, box(width + 16, -front - 9, back + 8, 12), 6, HUB_HEIGHT, [materials.block, materials.side], y)
        outlined(hub, box(width, -front, back, 9), SLOT_HEIGHT - HUB_HEIGHT - 6, HUB_HEIGHT + 6, [materials.block, materials.side], y)

        const top = SLOT_HEIGHT + 0.4
        solid(hub, new ShapeGeometry(box(slot, -10, 10, 5)(3)), materials.line, top, y)
        solid(hub, new ShapeGeometry(box(slot, -10, 10, 5)(0)), materials.slit, top + 0.3, y)

        const notch = (x: number) => new Shape([[-5, -9], [5, -9], [0, 0]].map(([dx, dy]) => new Vector2(x + dx, dy - 17)))
        const carved = [-2, -1, 0, 1, 2].map((i) => notch((i * slot) / 6))
        const crack = (x: number, side: number) => new Shape([[0, -front + 3], [side * 7, -front + 11], [side * 4, -front + 13], [side * 13, -front + 22], [side * 3, -front + 15], [side * 5, -front + 12], [-side * 3, -front + 3]]
            .map(([dx, dy]) => new Vector2(x + dx, dy)))
        solid(hub, new ShapeGeometry([...carved, crack(-width / 2 + 16, 1), crack(width / 2 - 20, -1)]), materials.crack, top, y)

        for (const side of [-1, 1]) {
            const pillar = new Group()
            pillar.position.set(side * (slot / 2 + 7), y, SLOT_HEIGHT - 2)
            pillar.rotation.x = STONE_TILT * RAD
            hub.add(pillar)
            const block = (w: number, h: number, d: number, bottom: number) => {
                solid(pillar, new BoxGeometry(w, h, d).translate(0, bottom + h / 2, 0), materials.side)
                solid(pillar, new BoxGeometry(w + 2 * OUTLINE, h + 2 * OUTLINE, d + 2 * OUTLINE).translate(0, bottom + h / 2, 0), materials.outline)
            }
            block(10, 40, 12, 0)
            block(15, 10, 16, 40)
        }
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
            const card = solid(group, cardGeometry(cardWidth), [materials.card, materials.line], 0, 0, (i - (count - 1) / 2) * (cardWidth + SLOT_GAP))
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

    const nudge = (id: string, strength = 1) => {
        const entry = played.get(id)
        if (!entry) return
        gsap.killTweensOf(entry.group.position, 'z')
        gsap.timeline({ onUpdate: invalidate })
            .to(entry.group.position, { z: REST + 22 * strength, duration: 0.12, ease: 'power2.out' })
            .to(entry.group.position, { z: REST, duration: 0.16, ease: 'power2.in' })
    }

    /** Finishes a turn that starts on the board: from standing on its edge at `lift` down to its back. */
    const layFaceDown = (id: string, lift: number) => {
        const tl = gsap.timeline({ onUpdate: invalidate })
        played.get(id)?.group.children.forEach((card) => {
            tl.fromTo(card.rotation, { y: -Math.PI / 2 }, { y: 0, duration: 0.4, ease: 'power1.out' }, 0)
                .fromTo(card.position, { z: lift }, { z: 0, duration: 0.35, ease: 'power2.in' }, 0.25)
        })
        return tl
    }

    const resize = (unit: number) => {
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO))
        renderer.setSize(CANVAS_UNITS * unit, CANVAS_UNITS * unit, false)
        invalidate()
    }

    // The first picture compiles the shaders and uploads the drawings, so nothing hitches later on.
    const warmUp = () => renderer.render(scene, camera)

    const dispose = () => {
        disposed = true
        cancelAnimationFrame(frame)
        played.forEach(({ group }) => stopTweens(group))
        gsap.killTweensOf(rotor.rotation)
        clear(rotor)
        clear(hub)
        ground.geometry.dispose()
        steps.dispose()
        Object.values(materials).forEach((material) => {
            const map = (material as MeshBasicMaterial).map as Texture | null
            map?.dispose()
            material.dispose()
        })
        renderer.dispose()
        renderer.forceContextLoss()
    }

    return { setLayout, setPlayed, grind, layFaceDown, reset, nudge, warmUp, resize, dispose }
}

export type StoneScene = Awaited<ReturnType<typeof createStoneScene>>
