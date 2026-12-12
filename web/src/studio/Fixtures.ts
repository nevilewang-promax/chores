import * as THREE from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

type Point = [number, number, number]
const oak = 0xd7ac7c
const oakEdge = 0xb18760
const porcelain = 0xfffcf4
const linen = 0xf3eddf
const sage = 0x86a599
const graphite = 0x343d3d
const brass = 0xcb9859
const quarterTurn = Math.PI / 2

// Each static assembly becomes one vertex-coloured mesh. Wall-mounted pieces
// keep their own batches so they can be hidden along with their supporting wall.
class Assembly {
  private readonly parts: THREE.BufferGeometry[] = []

  add(shape: THREE.BufferGeometry, color: number, position: Point, rotation?: Point) {
    const geometry = shape.index ? shape.toNonIndexed() : shape
    if (rotation) geometry.applyQuaternion(new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)))
    geometry.translate(...position)
    const tint = new THREE.Color(color)
    const count = geometry.getAttribute('position').count
    const colors = new THREE.BufferAttribute(new Float32Array(count * 3), 3)
    for (let i = 0; i < count; i++) colors.setXYZ(i, tint.r, tint.g, tint.b)
    geometry.setAttribute('color', colors)
    this.parts.push(geometry)
  }

  box(color: number, size: Point, position: Point, radius = 0, rotation?: Point) {
    const geometry = radius
      ? new RoundedBoxGeometry(...size, 1, radius)
      : new THREE.BoxGeometry(...size)
    this.add(geometry, color, position, rotation)
  }

  cylinder(color: number, radius: number, height: number, position: Point, rotation?: Point, bottom = radius) {
    this.add(new THREE.CylinderGeometry(radius, bottom, height, 24), color, position, rotation)
  }

  oval(color: number, radii: Point, position: Point, rotation?: Point) {
    this.add(new THREE.SphereGeometry(1, 16, 10).scale(...radii), color, position, rotation)
  }

  mesh(name: string) {
    const geometry = mergeGeometries(this.parts)
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({vertexColors:true, roughness:0.72}))
    mesh.name = name
    mesh.castShadow = true
    mesh.receiveShadow = true
    return mesh
  }
}

function faucet(model: Assembly, x: number, y: number, z: number) {
  model.cylinder(brass, 0.024, 0.026, [x, y + 0.013, z])
  model.cylinder(brass, 0.014, 0.2, [x, y + 0.1, z])
  const arch = new THREE.TorusGeometry(0.082, 0.014, 8, 16, Math.PI)
  model.add(arch, brass, [x, y + 0.2, z + 0.082], [0, quarterTurn, 0])
  model.cylinder(brass, 0.016, 0.04, [x, y + 0.18, z + 0.164])
  model.cylinder(brass, 0.008, 0.075, [x + 0.04, y + 0.072, z], [0, 0, quarterTurn])
}

function herbPot(model: Assembly, x: number, z: number) {
  model.cylinder(0xc07151, 0.089, 0.13, [x, 0.975, z], undefined, 0.063)
  model.cylinder(0xe38d61, 0.095, 0.026, [x, 1.036, z])
  model.cylinder(0x72583e, 0.08, 0.009, [x, 1.05, z])
  for (let i = 0; i < 10; i++) {
    const angle = i * Math.PI * 0.76
    const rise = 0.07 + (i % 3) * 0.025
    model.oval([0x4c7551, 0x729151, 0x93aa65][i % 3], [0.038, 0.11, 0.028],
      [x + Math.sin(angle) * 0.052, 1.04 + rise, z + Math.cos(angle) * 0.052],
      [Math.cos(angle) * 0.75, 0, -Math.sin(angle) * 0.75])
  }
}

// Local X runs along the countertop, local Z points into the room.
function kitchen(base: Assembly, wall: Assembly) {
  base.box(0x997d60, [2.16, 0.115, 0.51], [-0.31, 0.065, 0.29])
  base.box(oakEdge, [2.16, 0.74, 0.58], [-0.31, 0.49, 0.314], 0.012)
  base.box(0xf8f2e7, [2.18, 0.062, 0.65], [-0.31, 0.88, 0.336], 0.012)
  for (const x of [-1.238, 0.265, 0.6]) {
    base.box(oak, [0.319, 0.735, 0.04], [x, 0.49, 0.619], 0.011)
    base.box(oakEdge, [0.17, 0.018, 0.035], [x, 0.797, 0.649], 0.006)
  }
  for (const y of [0.25, 0.49, 0.73]) {
    base.box(oak, [0.544, 0.23, 0.042], [-0.18, y, 0.619], 0.01)
    base.box(oakEdge, [0.24, 0.018, 0.032], [-0.18, y + 0.064, 0.65], 0.006)
  }

  // Integrated oven, ceramic hob and a small enamel casserole.
  base.box(graphite, [0.595, 0.59, 0.052], [-0.77, 0.556, 0.624], 0.018)
  base.box(oak, [0.59, 0.13, 0.037], [-0.77, 0.185, 0.62], 0.009)
  base.box(0x566162, [0.5, 0.34, 0.012], [-0.77, 0.49, 0.652], 0.006)
  base.box(0xd0cec2, [0.49, 0.029, 0.042], [-0.77, 0.699, 0.673], 0.01)
  for (const x of [-0.976, -0.564]) {
    base.cylinder(linen, 0.031, 0.026, [x, 0.79, 0.66], [quarterTurn, 0, 0])
  }
  base.box(graphite, [0.582, 0.016, 0.485], [-0.77, 0.919, 0.358], 0.008)
  for (const x of [-0.91, -0.635]) {
    for (const z of [0.24, 0.474]) {
      base.add(new THREE.TorusGeometry(0.091, 0.005, 5, 24), 0x8c9490, [x, 0.928, z], [quarterTurn, 0, 0])
    }
  }
  base.cylinder(0xaf5033, 0.111, 0.131, [-0.91, 0.993, 0.47])
  base.cylinder(0xe57e52, 0.118, 0.027, [-0.91, 1.068, 0.47])
  base.oval(graphite, [0.033, 0.024, 0.033], [-0.91, 1.098, 0.47])
  for (const x of [-1.04, -0.78]) base.box(0xbd6038, [0.067, 0.026, 0.06], [x, 1.032, 0.47], 0.012)

  // Undermount basin, strainer, and prep area.
  base.box(0xa6b2ac, [0.533, 0.024, 0.396], [0.419, 0.913, 0.393], 0.012)
  base.box(0x718681, [0.479, 0.014, 0.345], [0.419, 0.925, 0.393], 0.007)
  base.cylinder(0xc0c7bf, 0.046, 0.006, [0.42, 0.934, 0.345])
  base.cylinder(graphite, 0.024, 0.008, [0.42, 0.935, 0.345])
  faucet(base, 0.419, 0.912, 0.134)
  base.box(0xca9257, [0.344, 0.034, 0.238], [-0.149, 0.928, 0.44], 0.014, [0, -0.12, 0])
  base.box(0xca9257, [0.112, 0.032, 0.075], [0.045, 0.928, 0.464], 0.013)
  herbPot(base, -0.31, 0.17)

  // Full-height pantry refrigerator at the bathroom end.
  base.box(0xdad7ca, [0.619, 1.965, 0.598], [1.087, 0.998, 0.312], 0.043)
  for (const [y, height] of [[0.35, 0.642], [1.342, 1.295]]) {
    base.box(porcelain, [0.618, height, 0.097], [1.087, y, 0.615], 0.038)
  }
  for (const y of [0.504, 0.881]) base.box(brass, [0.024, 0.247, 0.045], [0.856, y, 0.676], 0.012)

  // Glazed backsplash, wall cupboards, range hood and open display shelf.
  wall.box(0xb9c6ba, [2.16, 0.84, 0.032], [-0.31, 1.33, 0.019])
  for (let row = 0; row < 6; row++) {
    for (let column = 0; column < 10; column++) {
      const shade = [0xe8ecdc, 0xe0e7d8, 0xdbe4d7][(row * 2 + column * 5) % 3]
      wall.box(shade, [0.209, 0.133, 0.011], [-1.282 + column * 0.216, 0.982 + row * 0.14, 0.039])
    }
  }
  wall.box(oak, [1.21, 0.742, 0.34], [-0.788, 1.958, 0.183], 0.014)
  for (const x of [-1.09, -0.485]) {
    wall.box(linen, [0.595, 0.732, 0.042], [x, 1.958, 0.361], 0.014)
    wall.box(brass, [0.155, 0.015, 0.028], [x, 1.639, 0.394], 0.006)
  }
  wall.box(0xb1b5ac, [0.699, 0.066, 0.472], [-0.77, 1.556, 0.254], 0.019)
  wall.box(0xffe6a3, [0.65, 0.011, 0.029], [-0.77, 1.518, 0.44])
  for (const y of [1.484, 1.882]) {
    wall.box(oak, [0.933, 0.047, 0.261], [0.293, y, 0.156], 0.012)
    for (const x of [-0.009, 0.584]) {
      wall.box(oakEdge, [0.031, 0.123, 0.123], [x, y - 0.075, 0.087], 0.009, [Math.PI / 4, 0, 0])
    }
  }
  for (let i = 0; i < 3; i++) {
    const x = 0.025 + i * 0.229
    const height = 0.144 + i * 0.047
    wall.cylinder([linen, sage, porcelain][i], 0.074, height, [x, 1.508 + height / 2, 0.163])
    wall.cylinder(oak, 0.079, 0.024, [x, 1.519 + height, 0.163])
    wall.cylinder(porcelain, 0.109, 0.065, [0.491, 1.936 + i * 0.035, 0.148], undefined, 0.068)
  }
  wall.cylinder(sage, 0.098, 0.161, [0.105, 1.986, 0.142], undefined, 0.073)
}

// Bathroom origin is the northwest corner. Leave an 85 cm opening to the south.
function bathroom(base: Assembly, north: Assembly, west: Assembly) {
  base.box(0xcacbc1, [2.05, 0.03, 2.1], [1.025, 0.015, 1.05])
  for (let i = 0; i < 5; i++) {
    for (let j = 0; j < 5; j++) {
      base.box((i + j) % 2 ? 0xdddcd0 : 0xe3e1d7, [0.401, 0.017, 0.411], [0.205 + i * 0.41, 0.036, 0.21 + j * 0.42])
    }
  }
  for (const [x, z, width, depth] of [[1.995, 1.05, 0.11, 2.1], [0.425, 2.045, 0.85, 0.11], [1.82, 2.045, 0.24, 0.11]]) {
    base.box(0xe5e0d2, [width, 0.818, depth], [x, 0.443, z])
    base.box(oak, [width, 0.039, depth], [x, 0.87, z], 0.009)
  }

  // Shower tray and rain shower on the west wall.
  base.box(porcelain, [0.942, 0.071, 0.974], [0.48, 0.078, 0.496], 0.025)
  base.box(0xe2e7e2, [0.87, 0.009, 0.903], [0.48, 0.116, 0.496])
  base.box(0x818983, [0.059, 0.009, 0.381], [0.147, 0.123, 0.484])
  west.cylinder(brass, 0.016, 1.21, [0.086, 1.51, 0.465])
  west.cylinder(brass, 0.016, 0.38, [0.268, 2.111, 0.465], [0, 0, quarterTurn])
  west.cylinder(brass, 0.131, 0.042, [0.443, 2.087, 0.465])
  west.cylinder(graphite, 0.12, 0.012, [0.443, 2.063, 0.465])
  west.cylinder(brass, 0.035, 0.286, [0.087, 0.988, 0.465], [quarterTurn, 0, 0])
  for (const z of [0.045, 0.953]) base.box(brass, [0.026, 1.881, 0.026], [0.944, 1.052, z], 0.006)
  base.box(brass, [0.027, 0.028, 0.938], [0.944, 1.991, 0.5], 0.006)

  // Wall-hung oak vanity, ceramic vessel sink and brass-framed mirror.
  north.box(oakEdge, [0.795, 0.444, 0.457], [1.459, 0.508, 0.254], 0.017)
  for (const y of [0.405, 0.625]) {
    north.box(oak, [0.784, 0.205, 0.038], [1.459, y, 0.491], 0.01)
    north.box(brass, [0.178, 0.018, 0.027], [1.459, y + 0.045, 0.524], 0.007)
  }
  north.box(porcelain, [0.83, 0.046, 0.518], [1.459, 0.754, 0.275], 0.015)
  const bowlProfile = [
    [0, 0], [0.135, 0], [0.185, 0.022], [0.221, 0.065], [0.238, 0.12],
    [0.234, 0.13], [0.218, 0.13], [0.196, 0.069], [0.154, 0.042], [0, 0.025],
  ].map(([radius, height]) => new THREE.Vector2(radius, height))
  const bowl = new THREE.LatheGeometry(bowlProfile, 32).scale(1, 1, 0.718)
  north.add(bowl, porcelain, [1.461, 0.777, 0.322])
  north.cylinder(0x89958d, 0.026, 0.006, [1.461, 0.805, 0.322])
  faucet(north, 1.461, 0.78, 0.108)
  north.cylinder(brass, 0.336, 0.05, [1.46, 1.514, 0.058], [quarterTurn, 0, 0])
  north.cylinder(0xb8ced0, 0.313, 0.021, [1.46, 1.514, 0.087], [quarterTurn, 0, 0])
  north.box(0xd6e5e3, [0.045, 0.356, 0.003], [1.374, 1.581, 0.099], 0, [0, 0, -0.57])
  north.box(0xd6e5e3, [0.018, 0.258, 0.003], [1.454, 1.568, 0.099], 0, [0, 0, -0.57])
  north.cylinder(sage, 0.048, 0.159, [1.78, 0.856, 0.322])
  north.cylinder(brass, 0.021, 0.038, [1.78, 0.952, 0.322])
  north.box(brass, [0.078, 0.016, 0.016], [1.757, 0.975, 0.322], 0.005)

  // Compact WC, cotton bath mat and folded hand towel.
  base.box(porcelain, [0.184, 0.702, 0.389], [0.147, 0.404, 1.509], 0.054)
  base.box(porcelain, [0.202, 0.043, 0.404], [0.15, 0.77, 1.509], 0.018)
  base.cylinder(0xb1bbb8, 0.043, 0.009, [0.15, 0.797, 1.509])
  base.oval(porcelain, [0.285, 0.197, 0.191], [0.394, 0.31, 1.509])
  base.box(porcelain, [0.31, 0.295, 0.297], [0.293, 0.193, 1.509], 0.066)
  base.oval(0xd1d9d4, [0.264, 0.055, 0.199], [0.433, 0.465, 1.509])
  base.oval(porcelain, [0.269, 0.047, 0.202], [0.433, 0.494, 1.509])
  base.box(sage, [0.726, 0.029, 0.46], [1.451, 0.059, 0.889], 0.014)
  for (const x of [1.164, 1.732]) base.box(0xd0dccc, [0.031, 0.003, 0.457], [x, 0.075, 0.889])
  base.box(0xe3b78e, [0.154, 0.073, 0.327], [1.973, 0.916, 1.389], 0.03)
  base.box(0xe3b78e, [0.055, 0.296, 0.327], [1.924, 0.782, 1.389], 0.018)
}

export function createFixtures(): THREE.Group {
  const root = new THREE.Group()
  const west = new THREE.Group()
  const north = new THREE.Group()
  west.name = 'wall-west'
  north.name = 'wall-north'
  root.add(west, north)

  const cabinets = new Assembly()
  const cupboards = new Assembly()
  kitchen(cabinets, cupboards)
  const lower = cabinets.mesh('kitchen')
  const upper = cupboards.mesh('cupboards')
  for (const part of [lower, upper]) {
    part.rotation.y = quarterTurn
    part.position.set(-3.5, 0, 1.05)
  }
  root.add(lower)
  west.add(upper)

  const bath = new Assembly()
  const vanity = new Assembly()
  const shower = new Assembly()
  bathroom(bath, vanity, shower)
  const floor = bath.mesh('bathroom')
  const mirror = vanity.mesh('vanity')
  const rail = shower.mesh('shower')
  for (const part of [floor, mirror, rail]) part.position.set(-3.5, 0, -2.5)
  root.add(floor)
  north.add(mirror)
  west.add(rail)

  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(0.013, 1.863, 0.899),
    new THREE.MeshStandardMaterial({
      color: 0xb1dad7, transparent: true, opacity: 0.24, roughness: 0.14, depthWrite: false,
    }),
  )
  glass.name = 'shower-glass'
  glass.position.set(-3.5 + 0.944, 1.047, -2.5 + 0.5)
  root.add(glass)
  return root
}
