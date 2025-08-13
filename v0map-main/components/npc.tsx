import * as THREE from "three"
import { AnimationType } from "./animation-manager"
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader"

// Add tablePosition property to NPCData interface
export interface NPCData {
  id: number
  name: string
  model: string
  color: string
  streamlitUrl: string
  position: THREE.Vector3
  targetPosition: THREE.Vector3
  speed: number
  rotationSpeed: number
  interactionRadius: number
  glbUrl?: string
  dialogue?: string[]
  tablePosition?: THREE.Vector3 // Add this line
}

export class NPC {
  public mesh: THREE.Mesh | THREE.Group
  public id: number
  public name: string
  public streamlitUrl: string
  private targetPosition: THREE.Vector3
  private speed: number
  private rotationSpeed: number
  public interactionRadius: number
  private direction: THREE.Vector3
  private isMoving: boolean
  private wanderTimer: number
  private scene: THREE.Scene
  private isActive = true
  private nameLabel: THREE.Sprite | null = null
  private isInMeeting = false
  private originalPosition: THREE.Vector3
  private originalTargetPosition: THREE.Vector3
  private meetingPosition: THREE.Vector3 | null = null
  private modelType: string
  private glbModel: THREE.Group | null = null
  private loadingAttempted = false
  private camera: THREE.Camera | null = null

  // Animation properties
  private mixer: THREE.AnimationMixer | null = null
  private animations: Map<string, THREE.AnimationAction> = new Map()
  private currentAnimation: string | null = null
  private animationEnabled = true
  private dialogue: string[]

  // Add tablePosition and atTable properties to NPC class
  private tablePosition: THREE.Vector3 | null = null
  private atTable = false

  constructor(scene: THREE.Scene, data: NPCData, camera: THREE.Camera | null = null) {
    this.id = data.id
    this.name = data.name
    this.streamlitUrl = data.streamlitUrl
    this.speed = data.speed
    this.rotationSpeed = data.rotationSpeed
    this.interactionRadius = data.interactionRadius
    this.targetPosition = data.targetPosition.clone()
    this.originalPosition = data.position.clone()
    this.originalTargetPosition = data.targetPosition.clone()
    this.direction = new THREE.Vector3()
    this.isMoving = true
    this.wanderTimer = 0
    this.scene = scene
    this.modelType = data.model
    this.glbModel = null
    this.dialogue = data.dialogue || [] // Initialize dialogue
    this.camera = camera

    // Initialize table position if provided
    this.tablePosition = data.tablePosition ? data.tablePosition.clone() : null

    // Create default NPC mesh that will be used as fallback
    const geometry = new THREE.CapsuleGeometry(0.5, 1.5, 4, 8)
    const material = new THREE.MeshStandardMaterial({
      color: data.color,
      transparent: true,
      opacity: 0.9,
    })
    this.mesh = new THREE.Mesh(geometry, material)
    this.mesh.position.copy(data.position)
    this.mesh.position.y = 1
    this.mesh.castShadow = true
    this.mesh.receiveShadow = true
    this.mesh.userData = { type: "npc", npcId: this.id }
    scene.add(this.mesh)

    // Add name label above NPC
    this.addNameLabel()

    // If GLB URL is provided, try to load it
    if (data.glbUrl) {
      // Make the default mesh semi-transparent while loading
      if (this.mesh instanceof THREE.Mesh) {
        const mat = this.mesh.material as THREE.MeshStandardMaterial
        mat.opacity = 0.5
      }

      // Try to load the GLB model
      this.loadGLBModel(data.glbUrl, data.position, data.color)
    }
  }

  // Getter for NPC color
  private get color(): string {
    if (this.mesh instanceof THREE.Mesh && this.mesh.material instanceof THREE.MeshStandardMaterial) {
      return "#" + this.mesh.material.color.getHexString()
    }
    return "#ffffff" // Default to white if color can't be determined
  }

  // Add name label above NPC
  private addNameLabel() {
    // Create a canvas for the name label
    const canvas = document.createElement("canvas")
    canvas.width = 256
    canvas.height = 64
    const context = canvas.getContext("2d")

    if (context) {
      // Draw name on canvas
      context.fillStyle = "rgba(0, 0, 0, 0.5)"
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.font = "bold 32px Arial"
      context.textAlign = "center"
      context.textBaseline = "middle"
      context.fillStyle = this.color
      context.fillText(this.name, canvas.width / 2, canvas.height / 2)

      // Create sprite from canvas
      const texture = new THREE.CanvasTexture(canvas)
      const material = new THREE.SpriteMaterial({ map: texture })
      this.nameLabel = new THREE.Sprite(material)

      // Position label above NPC
      this.nameLabel.position.set(0, 2.2, 0)
      this.nameLabel.scale.set(2, 0.5, 1)

      // Add label to mesh
      this.mesh.add(this.nameLabel)
    }
  }

  // Also add a method to update the name label position in case the NPC model changes
  // Add this method after the addNameLabel method

  // Update name label position when model changes
  private updateNameLabelPosition() {
    if (this.nameLabel) {
      // Remove from current parent
      if (this.nameLabel.parent) {
        this.nameLabel.parent.remove(this.nameLabel)
      }

      // Add to current mesh
      this.mesh.add(this.nameLabel)

      // Position above the current mesh
      this.nameLabel.position.set(0, 2.2, 0)
    }
  }

  // Add these methods after the updateNameLabelPosition method and before the loadGLBModel method

  // Play animation by type
  private playAnimation(type: AnimationType) {
    // Skip if animations are disabled
    if (!this.animationEnabled) return

    try {
      // Skip if already playing this animation
      if (this.currentAnimation === type) return

      // Stop current animation if any
      if (this.currentAnimation && this.animations.has(this.currentAnimation)) {
        const currentAction = this.animations.get(this.currentAnimation)
        if (currentAction) {
          currentAction.fadeOut(0.5)
        }
      }

      // Start new animation if available
      if (this.animations.has(type)) {
        const newAction = this.animations.get(type)
        if (newAction) {
          newAction.reset()
          newAction.fadeIn(0.5)
          newAction.play()
          this.currentAnimation = type
        }
      } else {
        // If animation not available, create a simple animation on the fly
        this.currentAnimation = type
      }
    } catch (error) {
      console.warn(`Error playing animation ${type} for NPC ${this.name}:`, error)
      // Disable animations if there's an error to prevent further issues
      this.animationEnabled = false
    }
  }

  // Stop all animations
  private stopAnimations() {
    if (!this.mixer) return

    this.animations.forEach((action) => {
      action.stop()
    })
    this.currentAnimation = null
  }

  private loadGLBModel(url: string, position: THREE.Vector3, color: string) {
    if (this.loadingAttempted) return
    this.loadingAttempted = true

    try {
      const loader = new GLTFLoader()
      loader.load(
        url,
        (gltf) => {
          // Successfully loaded the model
          this.glbModel = gltf.scene

          // Scale and position the model
          this.glbModel.scale.set(1.5, 1.5, 1.5)
          this.glbModel.position.copy(position)
          this.glbModel.position.y = 0 // Position at ground level

          // Add to scene
          this.scene.add(this.glbModel)

          // Remove the placeholder mesh
          this.scene.remove(this.mesh)

          // Update the mesh reference to the new model
          this.mesh = this.glbModel

          // Update the name label position
          this.updateNameLabelPosition()

          // Add userData for raycasting
          this.glbModel.traverse((object) => {
            object.userData = { type: "npc", npcId: this.id }
          })
        },
        undefined,
        (error) => {
          console.error(`Error loading GLB model for NPC ${this.name}:`, error)
        },
      )
    } catch (error) {
      console.error(`Failed to load GLB model for NPC ${this.name}:`, error)
    }
  }

  // Add method to make NPC go to their table
  goToTable() {
    if (this.tablePosition) {
      this.isInMeeting = false
      this.meetingPosition = null
      this.atTable = true
      this.isMoving = true

      // Set target position to table position
      this.targetPosition = this.tablePosition.clone()
    }
  }

  // Modify the update method to handle table positioning
  update(deltaTime: number, playerPosition: THREE.Vector3) {
    if (!this.isActive) return

    try {
      // Update animation mixer
      if (this.mixer && this.animationEnabled) {
        try {
          this.mixer.update(deltaTime)
        } catch (error) {
          console.error(`Error updating animation mixer for NPC ${this.name}:`, error)
          this.animationEnabled = false
        }
      }

      if (this.isInMeeting && this.meetingPosition) {
        // Move towards meeting position
        this.moveToPosition(this.meetingPosition, deltaTime)

        // If close to meeting position, face center
        if (this.mesh.position.distanceTo(this.meetingPosition) < 0.5) {
          const centerDirection = new THREE.Vector3(0, 0, 0).sub(this.mesh.position).normalize()
          centerDirection.y = 0
          const targetRotation = Math.atan2(centerDirection.x, centerDirection.z)
          this.mesh.rotation.y = this.smoothRotateTowards(
            this.mesh.rotation.y,
            targetRotation,
            this.rotationSpeed * deltaTime,
          )

          // Stop walking animation when reached destination
          if (this.animationEnabled) {
            this.playAnimation(AnimationType.IDLE)
          }
        } else {
          // Play walking animation while moving
          if (this.animationEnabled) {
            this.playAnimation(AnimationType.WALKING)
          }
        }
        return
      }

      if (this.atTable && this.tablePosition) {
        // Move towards table position
        this.moveToPosition(this.tablePosition, deltaTime)

        // If close to table position, face forward
        if (this.mesh.position.distanceTo(this.tablePosition) < 0.5) {
          // Face a consistent direction (e.g., towards center)
          const centerDirection = new THREE.Vector3(0, 0, 0).sub(this.mesh.position).normalize()
          centerDirection.y = 0
          const targetRotation = Math.atan2(centerDirection.x, centerDirection.z)
          this.mesh.rotation.y = this.smoothRotateTowards(
            this.mesh.rotation.y,
            targetRotation,
            this.rotationSpeed * deltaTime,
          )

          // Stop walking animation when reached destination
          if (this.animationEnabled) {
            this.playAnimation(AnimationType.IDLE)
          }
        } else {
          // Play walking animation while moving
          if (this.animationEnabled) {
            this.playAnimation(AnimationType.WALKING)
          }
        }
        return
      }

      // Regular behavior when not in meeting
      // Check if player is within interaction radius
      const distanceToPlayer = this.mesh.position.distanceTo(playerPosition)

      if (distanceToPlayer < this.interactionRadius) {
        // Stop moving when player is near
        this.isMoving = false

        // Rotate to face the player
        const directionToPlayer = new THREE.Vector3().subVectors(playerPosition, this.mesh.position).normalize()
        directionToPlayer.y = 0 // Keep rotation on the horizontal plane

        const targetRotation = Math.atan2(directionToPlayer.x, directionToPlayer.z)
        this.mesh.rotation.y = this.smoothRotateTowards(
          this.mesh.rotation.y,
          targetRotation,
          this.rotationSpeed * deltaTime,
        )

        // Play idle animation when not moving
        if (this.animationEnabled) {
          this.playAnimation(AnimationType.IDLE)
        }
      } else {
        this.isMoving = true
        this.wander(deltaTime)

        // Play walking animation when moving
        if (this.isMoving && this.animationEnabled) {
          this.playAnimation(AnimationType.WALKING)
        } else if (this.animationEnabled) {
          this.playAnimation(AnimationType.IDLE)
        }
      }
    } catch (error) {
      console.error(`Error in update method for NPC ${this.name}:`, error)
      // Reset to idle state if anything goes wrong
      if (this.animationEnabled) {
        this.playAnimation(AnimationType.IDLE)
      }
    }
  }

  // Add method to break from table and return to random roaming
  breakFromTable() {
    this.atTable = false
    this.isMoving = true
    this.generateNewTargetPosition()

    // Start walking animation
    if (this.animationEnabled) {
      this.playAnimation(AnimationType.WALKING)
    }
  }

  private moveToPosition(position: THREE.Vector3, deltaTime: number) {
    try {
      // Calculate direction to target
      this.direction.subVectors(position, this.mesh.position).normalize()

      // Rotate towards movement direction with slight natural variation
      const randomOffset = (Math.random() - 0.5) * 0.05 // Small random rotation offset
      const targetRotation = Math.atan2(this.direction.x, this.direction.z) + randomOffset
      this.mesh.rotation.y = this.smoothRotateTowards(
        this.mesh.rotation.y,
        targetRotation,
        this.rotationSpeed * deltaTime,
      )

      // Move towards target with slight speed variations for more natural movement
      const speedVariation = 1.0 + Math.sin(Date.now() * 0.001) * 0.1
      const moveStep = this.speed * 1.5 * speedVariation * deltaTime // Move faster to meeting

      const newPosition = new THREE.Vector3(
        this.mesh.position.x + this.direction.x * moveStep,
        this.mesh.position.y,
        this.mesh.position.z + this.direction.z * moveStep,
      )

      // Simple collision check with room boundaries
      const roomSize = 45
      if (Math.abs(newPosition.x) < roomSize / 2 - 1 && Math.abs(newPosition.z) < roomSize / 2 - 1) {
        this.mesh.position.copy(newPosition)
      }
    } catch (error) {
      console.error("Error in moveToPosition:", error)
    }
  }

  // Modify the wander method to add more realistic movement patterns
  private wander(deltaTime: number) {
    try {
      this.wanderTimer -= deltaTime

      // Add occasional pauses for more natural movement
      if (Math.random() < 0.005 && this.isMoving) {
        this.isMoving = false
        // Resume moving after a short pause (1-3 seconds)
        setTimeout(
          () => {
            if (this.isActive) this.isMoving = true
          },
          Math.random() * 2000 + 1000,
        )

        // Play idle animation during pause
        if (this.animationEnabled) {
          this.playAnimation(AnimationType.IDLE)
        }
        return
      }

      // Generate new target position when timer expires or NPC is close to target
      if (this.wanderTimer <= 0 || this.mesh.position.distanceTo(this.targetPosition) < 0.5) {
        this.generateNewTargetPosition()
        // More varied timer for more natural movement patterns
        this.wanderTimer = Math.random() * 15 + 5 // 5-20 seconds
      }

      // Calculate direction to target
      this.direction.subVectors(this.targetPosition, this.mesh.position).normalize()

      // Rotate towards movement direction with slight randomness for more natural look
      const randomOffset = (Math.random() - 0.5) * 0.1 // Small random rotation offset
      const targetRotation = Math.atan2(this.direction.x, this.direction.z) + randomOffset
      this.mesh.rotation.y = this.smoothRotateTowards(
        this.mesh.rotation.y,
        targetRotation,
        this.rotationSpeed * deltaTime,
      )

      // Move towards target with slight speed variations
      if (this.isMoving) {
        // Add slight speed variations for more natural movement
        const speedVariation = 1.0 + Math.sin(Date.now() * 0.001) * 0.15
        const moveStep = this.speed * speedVariation * deltaTime

        const newPosition = new THREE.Vector3(
          this.mesh.position.x + this.direction.x * moveStep,
          this.mesh.position.y,
          this.mesh.position.z + this.direction.z * moveStep,
        )

        // Simple collision check with room boundaries
        const roomSize = 45
        if (Math.abs(newPosition.x) < roomSize / 2 - 1 && Math.abs(newPosition.z) < roomSize / 2 - 1) {
          this.mesh.position.copy(newPosition)
        } else {
          // If we would collide, generate a new target
          this.generateNewTargetPosition()
        }
      }
    } catch (error) {
      console.error("Error in wander method:", error)
      // Reset the wander timer to try again later
      this.wanderTimer = 5
    }
  }

  // Update target position generation to avoid walls
  private generateNewTargetPosition() {
    try {
      const roomSize = 40 // Slightly smaller than actual room to keep NPCs away from walls

      // 70% chance to use a more natural distribution
      if (Math.random() < 0.7) {
        // Create paths that follow along walls or through central areas
        if (Math.random() < 0.5) {
          // Path near walls (but not too close)
          const wallDistance = 3 + Math.random() * 2 // 3-5 units from wall
          const side = Math.floor(Math.random() * 4) // Choose a wall

          switch (side) {
            case 0: // North wall
              this.targetPosition.set(Math.random() * roomSize - roomSize / 2, 1, roomSize / 2 - wallDistance)
              break
            case 1: // East wall
              this.targetPosition.set(roomSize / 2 - wallDistance, 1, Math.random() * roomSize - roomSize / 2)
              break
            case 2: // South wall
              this.targetPosition.set(Math.random() * roomSize - roomSize / 2, 1, -roomSize / 2 + wallDistance)
              break
            case 3: // West wall
              this.targetPosition.set(-roomSize / 2 + wallDistance, 1, Math.random() * roomSize - roomSize / 2)
              break
          }
        } else {
          // Path through central areas
          const centerRadius = roomSize * 0.3 // Central 30% of room
          const angle = Math.random() * Math.PI * 2
          const radius = Math.random() * centerRadius
          this.targetPosition.set(Math.cos(angle) * radius, 1, Math.sin(angle) * radius)
        }
      } else {
        // Standard random position (30% chance)
        this.targetPosition.set(Math.random() * roomSize - roomSize / 2, 1, Math.random() * roomSize - roomSize / 2)
      }

      // Check if position is too close to current position (avoid short meaningless movements)
      if (this.mesh.position.distanceTo(this.targetPosition) < 5) {
        // If too close, try again with a different approach
        this.targetPosition.set(Math.random() * roomSize - roomSize / 2, 1, Math.random() * roomSize - roomSize / 2)
      }
    } catch (error) {
      console.error("Error in generateNewTargetPosition:", error)

      // Fallback to a simple random position if anything goes wrong
      const roomSize = 30 // Even smaller for safety
      const x = Math.random() * roomSize - roomSize / 2
      const z = Math.random() * roomSize - roomSize / 2
      this.targetPosition.set(x, 1, z)
    }
  }

  private smoothRotateTowards(current: number, target: number, maxDelta: number): number {
    // Normalize angles
    let delta = (target - current) % (Math.PI * 2)
    if (delta > Math.PI) delta -= Math.PI * 2
    if (delta < -Math.PI) delta += Math.PI * 2

    // Apply smooth rotation
    if (Math.abs(delta) > maxDelta) {
      return current + Math.sign(delta) * maxDelta
    } else {
      return target
    }
  }

  moveToPlayer(playerPosition: THREE.Vector3) {
    // Calculate position in front of the player
    // Get direction player is facing - use the yaw rotation directly instead of trying to access userData
    const playerRotation = playerPosition instanceof THREE.Object3D ? playerPosition.rotation.y : 0
    const playerDirection = new THREE.Vector3(0, 0, -1).applyQuaternion(
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, playerRotation, 0)),
    )

    // Position 3 units in front of player
    const targetPos = new THREE.Vector3(playerPosition.x, playerPosition.y, playerPosition.z).add(
      playerDirection.multiplyScalar(3),
    )

    // Ensure NPC is on the ground
    targetPos.y = 1

    // Set as meeting position to use existing movement logic
    this.isInMeeting = true
    this.meetingPosition = targetPos

    // Start walking animation
    if (this.animationEnabled) {
      this.playAnimation(AnimationType.WALKING)
    }

    return targetPos
  }

  joinMeeting(position: THREE.Vector3) {
    this.isInMeeting = true
    this.meetingPosition = position

    // Start walking animation
    if (this.animationEnabled) {
      this.playAnimation(AnimationType.WALKING)
    }
  }

  leaveMeeting() {
    this.isInMeeting = false
    this.meetingPosition = null
    this.targetPosition = this.originalTargetPosition.clone()
    // Generate a new random position to avoid all NPCs going to the same spot
    this.generateNewTargetPosition()

    // Start walking animation
    if (this.animationEnabled) {
      this.playAnimation(AnimationType.WALKING)
    }
  }

  setActive(active: boolean) {
    this.isActive = active
    this.mesh.visible = active

    // Stop animations if NPC is not active
    if (!active && this.mixer && this.animationEnabled) {
      this.stopAnimations()
    }
  }

  isVisible() {
    return this.isActive
  }

  dispose() {
    this.scene.remove(this.mesh)

    // Stop and dispose animations
    if (this.mixer && this.animationEnabled) {
      this.stopAnimations()
      this.mixer = null
    }

    // Dispose of geometries and materials
    if (this.glbModel) {
      this.glbModel.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          if (child.geometry) child.geometry.dispose()
          if (child.material) {
            if (Array.isArray(child.material)) {
              child.material.forEach((material) => material.dispose())
            } else {
              child.material.dispose()
            }
          }
        }
      })
    } else if (this.mesh instanceof THREE.Mesh) {
      if (this.mesh.geometry) this.mesh.geometry.dispose()
      if (this.mesh.material) {
        if (Array.isArray(this.mesh.material)) {
          this.mesh.material.forEach((material) => material.dispose())
        } else {
          this.mesh.material.dispose()
        }
      }
    }
  }

  // Method to get the next dialogue line
  getNextDialogue(): string | undefined {
    if (this.dialogue.length > 0) {
      return this.dialogue[Math.floor(Math.random() * this.dialogue.length)]
    }
    return undefined
  }

  // Set camera for raycasting against sprites
  setCamera(camera: THREE.Camera) {
    this.camera = camera
  }
}

export class NPCManager {
  private npcs: NPC[] = []
  private scene: THREE.Scene
  private isMeetingActive = false
  private camera: THREE.Camera | null = null

  constructor(scene: THREE.Scene, camera: THREE.Camera | null = null) {
    this.scene = scene
    this.camera = camera
  }

  createNPCs(npcData: NPCData[]) {
    npcData.forEach((data) => {
      const npc = new NPC(this.scene, data, this.camera)
      this.npcs.push(npc)
    })
  }

  update(deltaTime: number, playerPosition: THREE.Vector3) {
    this.npcs.forEach((npc) => {
      npc.update(deltaTime, playerPosition)
    })
  }

  getNPCById(id: number): NPC | undefined {
    return this.npcs.find((npc) => npc.id === id)
  }

  getNPCsInRange(position: THREE.Vector3, range: number): NPC[] {
    return this.npcs.filter((npc) => {
      return npc.mesh.position.distanceTo(position) <= range && npc.isVisible()
    })
  }

  toggleNPC(id: number) {
    const npc = this.getNPCById(id)
    if (npc) {
      npc.setActive(!npc.isVisible())
    }
  }

  setAllNPCs(active: boolean) {
    this.npcs.forEach((npc) => npc.setActive(active))
  }

  getActiveNPCIds(): Set<number> {
    return new Set(this.npcs.filter((npc) => npc.isVisible()).map((npc) => npc.id))
  }

  callMeeting() {
    if (this.isMeetingActive) return

    this.isMeetingActive = true
    const activeNpcs = this.npcs.filter((npc) => npc.isVisible())

    // Calculate positions in a circle formation
    const radius = 5 // Radius of the circle
    const center = new THREE.Vector3(0, 1, 0) // Center of the room

    activeNpcs.forEach((npc, index) => {
      const angle = (index / activeNpcs.length) * Math.PI * 2
      const x = center.x + Math.sin(angle) * radius
      const z = center.z + Math.cos(angle) * radius
      const position = new THREE.Vector3(x, 1, z)
      npc.joinMeeting(position)
    })
  }

  endMeeting() {
    if (!this.isMeetingActive) return

    this.isMeetingActive = false
    this.npcs.forEach((npc) => {
      npc.leaveMeeting()
    })
  }

  toggleMeeting() {
    if (this.isMeetingActive) {
      this.endMeeting()
    } else {
      this.callMeeting()
    }
    return this.isMeetingActive
  }

  callNPC(id: number, playerPosition: THREE.Vector3 | THREE.Object3D) {
    const npc = this.getNPCById(id)
    if (!npc) return null

    // Move this NPC to the player
    const targetPosition = npc.moveToPlayer(playerPosition)

    return targetPosition
  }

  replaceNPC(id: number, newNPCData: NPCData) {
    // Find the NPC to replace
    const index = this.npcs.findIndex((npc) => npc.id === id)
    if (index === -1) return false

    // Remove the old NPC
    this.npcs[index].dispose()

    // Create a new NPC with the new data but keep the same ID
    const updatedData = {
      ...newNPCData,
      id: id, // Keep the original ID
    }

    const newNPC = new NPC(this.scene, updatedData, this.camera)
    this.npcs[index] = newNPC

    return true
  }

  isMeeting() {
    return this.isMeetingActive
  }

  dispose() {
    this.npcs.forEach((npc) => npc.dispose())
    this.npcs = []
  }

  // Method to get the next dialogue line from an NPC
  getNPCNextDialogue(id: number): string | undefined {
    const npc = this.getNPCById(id)
    if (npc) {
      return npc.getNextDialogue()
    }
    return undefined
  }

  // Set camera for all NPCs
  setCamera(camera: THREE.Camera) {
    this.camera = camera
    this.npcs.forEach((npc) => {
      npc.setCamera(camera)
    })
  }

  // Add methods to make all NPCs go to their tables or break from tables

  sendAllToTables() {
    this.npcs.forEach((npc) => {
      if (npc.isVisible()) {
        npc.goToTable()
      }
    })
  }

  breakAllFromTables() {
    this.npcs.forEach((npc) => {
      if (npc.isVisible()) {
        npc.breakFromTable()
      }
    })
  }

  // Add method to check if NPCs are at tables
  areNPCsAtTables(): boolean {
    return this.npcs.some((npc) => npc.isVisible() && (npc as any).atTable)
  }
}
