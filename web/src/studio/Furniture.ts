import * as THREE from 'three'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'

const oak = '#d5a878'
const edge = '#bb885a'
const walnut = '#835a40'
const ivory = '#fff6e5'
const linen = '#e6d9c3'
const clay = '#c97750'
const sage = '#96ae94'
const pine = '#416456'
const brass = '#c19758'
const sides = [-1, 1]

// Model pieces use metres, with Y up and the furniture front facing +Z.
// Bake the colours and transforms once so even a detailed item costs one draw call.
class Model {
  private pieces: THREE.BufferGeometry[] = []

  private piece(shape: THREE.BufferGeometry, color: string, x: number, y: number, z: number) {
    const geometry = shape.index ? shape.toNonIndexed() : shape
    geometry.deleteAttribute('uv')
    const tint = new THREE.Color(color)
    const colors = new Float32Array(geometry.getAttribute('position').count * 3)
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i)
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    geometry.translate(x, y, z)
    this.pieces.push(geometry)
  }

  box(color: string, x: number, y: number, z: number, width: number, height: number, depth: number,
      radius = 0, pitch = 0, yaw = 0, roll = 0) {
    const shape = radius > 0
      ? new RoundedBoxGeometry(width, height, depth, 1, radius)
      : new THREE.BoxGeometry(width, height, depth)
    shape.rotateX(pitch).rotateY(yaw).rotateZ(roll)
    this.piece(shape, color, x, y, z)
  }

  cylinder(color: string, x: number, y: number, z: number, top: number, bottom: number, height: number) {
    this.piece(new THREE.CylinderGeometry(top, bottom, height, 24), color, x, y, z)
  }

  oval(color: string, x: number, y: number, z: number, rx: number, ry: number, rz: number, roll = 0, yaw = 0) {
    const shape = new THREE.SphereGeometry(1, 12, 8)
    shape.scale(rx, ry, rz).rotateZ(roll).rotateY(yaw)
    this.piece(shape, color, x, y, z)
  }

  legs(x: number, z: number, height: number, radius: number) {
    for (const sx of sides) {
      for (const sz of sides) {
        this.cylinder(edge, sx * x, height / 2, sz * z, radius, radius * 0.72, height)
      }
    }
  }

  finish(itemId: string) {
    const group = new THREE.Group()
    group.name = itemId
    const geometry = mergeGeometries(this.pieces)
    const material = new THREE.MeshStandardMaterial({vertexColors: true, roughness: 0.84})
    const mesh = new THREE.Mesh(geometry, material)
    mesh.castShadow = true
    mesh.receiveShadow = true
    group.add(mesh)
    return group
  }
}

function carpet(model: Model, large: boolean) {
  const width = large ? 2 : 0.9
  const depth = large ? 1.4 : 0.55
  const ground = large ? linen : '#ca925e'
  const accent = large ? '#718d81' : walnut
  model.box(ground, 0, 0.012, 0, width - 0.08, 0.024, depth, 0.01)
  for (const side of sides) {
    for (const inset of [0.09, 0.14]) {
      model.box(accent, side * (width / 2 - inset), 0.025, 0, 0.016, 0.003, depth - 0.02)
    }
    const count = large ? 26 : 13
    for (let i = 0; i < count; i++) {
      const z = ((i + 0.5) / count - 0.5) * depth
      model.box(ground, side * (width / 2 - 0.022), 0.008, z, 0.044, 0.009, 0.021)
    }
  }
  const size = large ? 0.26 : 0.13
  for (const x of [-size * 1.6, 0, size * 1.6]) {
    model.box(accent, x, 0.026, 0, size, 0.004, size, 0, 0, Math.PI / 4)
    model.box(ground, x, 0.029, 0, size * 0.7, 0.004, size * 0.7, 0, 0, Math.PI / 4)
  }
}

function botanicalPrint(model: Model) {
  model.box(edge, 0, 0.46, -0.005, 0.72, 0.92, 0.07, 0.012)
  for (const side of sides) {
    model.box(oak, side * 0.345, 0.46, 0.029, 0.03, 0.92, 0.022, 0.006)
    model.box(oak, 0, 0.46 + side * 0.445, 0.029, 0.665, 0.03, 0.022, 0.006)
  }
  model.box(ivory, 0, 0.46, 0.032, 0.666, 0.866, 0.01)
  model.box('#f3e5cd', 0, 0.46, 0.037, 0.55, 0.74, 0.002)
  model.oval('#df916b', 0.11, 0.66, 0.038, 0.103, 0.103, 0.001)
  model.box(pine, -0.02, 0.408, 0.0385, 0.009, 0.59, 0.001, 0, 0, 0, 0.24)
  for (let i = 0; i < 6; i++) {
    const side = i % 2 ? 1 : -1
    model.oval(i % 3 ? pine : '#7c9980', 0.02 - i * 0.02 + side * 0.069,
      0.252 + i * 0.073, 0.039, 0.047, 0.107, 0.0009, -side * 0.88)
  }
}

function plant(model: Model) {
  model.cylinder('#d88964', 0, 0.114, 0, 0.148, 0.112, 0.228)
  model.cylinder('#e5a181', 0, 0.224, 0, 0.157, 0.155, 0.035)
  model.cylinder('#624b37', 0, 0.242, 0, 0.135, 0.135, 0.006)
  model.cylinder(pine, 0, 0.38, 0, 0.007, 0.012, 0.29)
  const greens = ['#688e5e', '#416c51', '#93ac66', '#517f62']
  for (let i = 0; i < 11; i++) {
    const angle = i * 2.4
    const radius = 0.106 - i * 0.008
    model.oval(greens[i % 4], Math.cos(angle) * radius, 0.33 + i * 0.023, -Math.sin(angle) * radius,
      0.033, 0.128, 0.054, -1.02 + i * 0.078, angle)
  }
}

function lamp(model: Model, tall: boolean) {
  const height = tall ? 1.52 : 0.49
  const radius = tall ? 0.23 : 0.175
  const shade = tall ? 0.31 : 0.195
  model.cylinder(tall ? walnut : oak, 0, 0.021, 0, radius * 0.75, radius * 0.78, 0.042)
  model.cylinder(brass, 0, height / 2, 0, 0.014, 0.016, height - 0.04)
  if (!tall) model.oval('#7ca098', 0, 0.152, 0, 0.1, 0.12, 0.1)
  model.cylinder('#ffe4ad', 0, height - shade / 2, 0, radius * 0.74, radius, shade)
  model.cylinder('#ffefc9', 0, height, 0, radius * 0.7, radius * 0.7, 0.003)
  model.cylinder(brass, 0, height + 0.009, 0, 0.017, 0.017, 0.018)
}

function books(model: Model) {
  const covers = [pine, clay, '#deb465']
  for (let i = 0; i < covers.length; i++) {
    const width = 0.32 - i * 0.024
    const depth = 0.24 - i * 0.026
    const y = 0.026 + i * 0.052
    const yaw = i === 1 ? -0.08 : i * 0.04
    for (const side of sides) {
      model.box(covers[i], 0, y + side * 0.022, 0, width, 0.008, depth, 0.003, 0, yaw)
    }
    const spine = depth / 2 - 0.006
    model.box(covers[i], Math.sin(yaw) * spine, y, Math.cos(yaw) * spine, width, 0.044, 0.012, 0.005, 0, yaw)
    model.box(ivory, 0, y, -0.003, width - 0.01, 0.037, depth - 0.014, 0, 0, yaw)
  }
  model.box(ivory, 0, 0.157, 0, 0.15, 0.002, 0.056, 0, 0, 0.08)
}

function sofa(model: Model) {
  model.legs(0.84, 0.32, 0.16, 0.043)
  model.box('#7e9986', 0, 0.232, 0, 1.98, 0.205, 0.885, 0.062)
  model.box('#88a190', 0, 0.54, -0.36, 1.95, 0.62, 0.18, 0.065)
  for (const side of sides) {
    model.box(sage, 0.905 * side, 0.434, 0.002, 0.19, 0.43, 0.895, 0.068)
    model.box('#adc1aa', side * 0.402, 0.403, 0.078, 0.793, 0.19, 0.74, 0.067)
    model.box(sage, side * 0.402, 0.69, -0.199, 0.794, 0.51, 0.204, 0.084, -0.14)
    model.box(side < 0 ? '#e5b375' : ivory, side * 0.576, 0.667, 0.009,
      0.365, 0.365, 0.143, 0.07, -0.26, -side * 0.29, -side * 0.19)
  }
}

function bed(model: Model) {
  model.legs(0.68, 0.907, 0.19, 0.047)
  model.box(oak, 0, 0.232, 0, 1.6, 0.194, 2.1, 0.038)
  model.box(oak, 0, 0.58, -0.993, 1.6, 0.79, 0.113, 0.049)
  model.box(linen, 0, 0.408, 0.05, 1.54, 0.236, 1.95, 0.07)
  for (const side of sides) {
    model.box(ivory, side * 0.37, 0.594, -0.706, 0.68, 0.175, 0.4, 0.08, 0.115)
  }
  model.box('#f8f2e5', 0, 0.56, 0.298, 1.58, 0.166, 1.49, 0.077)
  model.box('#e9e1d3', 0, 0.636, -0.357, 1.57, 0.08, 0.23, 0.037)
  model.box('#8ea9a3', 0, 0.648, 0.65, 1.596, 0.052, 0.49, 0.021)
  for (const z of [0.465, 0.49, 0.805, 0.83]) {
    model.box(linen, 0, 0.675, z, 1.57, 0.005, 0.009)
  }
}

function diningTable(model: Model) {
  model.legs(0.552, 0.287, 0.715, 0.041)
  model.box(edge, 0, 0.67, 0, 1.13, 0.084, 0.594, 0.016)
  model.box(oak, 0, 0.736, 0, 1.35, 0.062, 0.8, 0.029)
  model.box('#ecd1ac', 0, 0.767, 0, 0.335, 0.005, 0.79)
  model.cylinder('#a8b8ac', 0, 0.81, 0, 0.134, 0.078, 0.08)
  model.cylinder('#dae1cf', 0, 0.851, 0, 0.12, 0.12, 0.004)
  for (const side of sides) model.oval('#dfa049', side * 0.047, 0.867, 0.016, 0.045, 0.042, 0.045)
  model.oval('#b4bb61', 0, 0.876, -0.046, 0.045, 0.043, 0.045)
}

function chair(model: Model) {
  model.legs(0.185, 0.182, 0.43, 0.025)
  model.box(oak, 0, 0.438, 0.01, 0.5, 0.056, 0.48, 0.027)
  model.box('#d0b38f', 0, 0.476, 0.03, 0.46, 0.053, 0.408, 0.025)
  for (const side of sides) model.cylinder(edge, side * 0.192, 0.633, -0.216, 0.021, 0.024, 0.42)
  model.box(oak, 0, 0.804, -0.22, 0.5, 0.144, 0.06, 0.029)
}

function cabinet(model: Model) {
  model.legs(0.51, 0.134, 0.161, 0.034)
  model.box(edge, 0, 0.397, -0.018, 1.198, 0.5, 0.384, 0.018)
  model.box(oak, 0, 0.653, -0.008, 1.2, 0.036, 0.404, 0.013)
  for (const side of sides) {
    model.box('#e3bc90', side * 0.293, 0.398, 0.184, 0.574, 0.464, 0.024, 0.009)
    model.box(walnut, side * 0.067, 0.537, 0.202, 0.073, 0.018, 0.016, 0.005)
  }
}

export function createFurniture(itemId: string): THREE.Group {
  const model = new Model()
  switch (itemId) {
    case 'welcome-mat': carpet(model, false); break
    case 'rug': carpet(model, true); break
    case 'wall-print': botanicalPrint(model); break
    case 'small-plant': plant(model); break
    case 'table-lamp': lamp(model, false); break
    case 'books': books(model); break
    case 'sofa': sofa(model); break
    case 'bed': bed(model); break
    case 'dining-table': diningTable(model); break
    case 'chair': chair(model); break
    case 'floor-lamp': lamp(model, true); break
    case 'cabinet': cabinet(model); break
    default: return new THREE.Group()
  }
  return model.finish(itemId)
}
