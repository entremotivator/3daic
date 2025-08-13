"use client"

import type React from "react"
import { useCallback, useRef, useEffect } from "react"
import * as THREE from "three"

interface Keys {
  ArrowUp: boolean
  ArrowDown: boolean
  ArrowLeft: boolean
  ArrowRight: boolean
  KeyA: boolean
  KeyD: boolean
  w: boolean
  a: boolean
  s: boolean
  d: boolean
  Space: boolean // Added for flying up
  ShiftLeft: boolean // Added for flying down
}

interface Joystick {
  x: number
  y: number
}

export function useMovement(
  cameraRef: React.RefObject<THREE.PerspectiveCamera | null>,
  keysRef: React.RefObject<Keys>,
  moveJoystickRef: React.RefObject<Joystick>,
  rotateJoystickRef: React.RefObject<Joystick>,
  mouseRef: React.RefObject<{ x: number; y: number }>,
  sceneRef: React.RefObject<THREE.Scene | null>,
  flyingModeRef: React.RefObject<boolean>,
) {
  // Movement parameters
  const moveSpeed = 0.15
  const flyingSpeed = 0.35 // Increased flying speed for better control
  const rotationSpeed = 0.002
  const joystickRotationSpeed = 0.03
  const playerHeight = 1.7
  const movementDamping = 0.85 // Increased damping for smoother movement
  const playerRadius = 0.5 // Collision radius for the player
  const roomSize = 60 // Size of the gallery room
  const wallThickness = 0.5

  // Movement state
  const yawObject = useRef(new THREE.Object3D())
  const pitchObject = useRef(new THREE.Object3D())
  const currentVelocity = useRef(new THREE.Vector3(0, 0, 0))
  const raycaster = useRef(new THREE.Raycaster())
  const collisionObjects = useRef<THREE.Object3D[]>([])

  // Initialize movement objects
  useEffect(() => {
    if (cameraRef.current) {
      pitchObject.current.add(cameraRef.current)
      yawObject.current.add(pitchObject.current)
      yawObject.current.position.y = playerHeight
    }

    // Collect collision objects from the scene
    if (sceneRef.current) {
      sceneRef.current.traverse((object) => {
        // Only add walls and other solid objects to collision detection
        if (
          object instanceof THREE.Mesh &&
          (object.name.includes("Wall") ||
            object.userData.type === "wall" ||
            object.userData.type === "npc" ||
            object.userData.type === "exhibit")
        ) {
          collisionObjects.current.push(object)
        }
      })
    }
  }, [cameraRef, sceneRef])

  // Check for collisions in a given direction
  const checkCollision = useCallback(
    (position: THREE.Vector3, direction: THREE.Vector3): boolean => {
      // Skip collision detection when in flying mode
      if (flyingModeRef.current) return false

      raycaster.current.set(position, direction.normalize())
      const intersects = raycaster.current.intersectObjects(collisionObjects.current, true)
      return intersects.length > 0 && intersects[0].distance < playerRadius
    },
    [playerRadius, flyingModeRef],
  )

  // Keep player within room bounds
  const enforceRoomBounds = useCallback(
    (position: THREE.Vector3): THREE.Vector3 => {
      // Skip room bounds when in flying mode, but with a larger boundary
      const halfRoomSize = roomSize / 2 - playerRadius - wallThickness
      const boundaryMultiplier = flyingModeRef.current ? 2.0 : 1 // Even larger boundary in flying mode
      const boundary = halfRoomSize * boundaryMultiplier

      position.x = Math.max(-boundary, Math.min(boundary, position.x))

      // Only limit Y in flying mode to prevent going too high or below ground
      if (flyingModeRef.current) {
        const minHeight = 0.5 // Minimum height above ground
        const maxHeight = 60 // Increased maximum height for better flying experience
        position.y = Math.max(minHeight, Math.min(maxHeight, position.y))
      } else {
        // When not flying, maintain player height
        position.y = playerHeight
      }

      position.z = Math.max(-boundary, Math.min(boundary, position.z))

      return position
    },
    [roomSize, playerRadius, wallThickness, flyingModeRef],
  )

  const move = useCallback(() => {
    if (!cameraRef.current || !keysRef.current) return

    // Movement direction
    const direction = new THREE.Vector3()
    const sideVector = new THREE.Vector3()

    // Forward/backward movement
    direction.set(0, 0, -1).applyQuaternion(yawObject.current.quaternion)

    // In flying mode, preserve Y direction for upward/downward flying
    if (!flyingModeRef.current) {
      direction.y = 0
    }

    direction.normalize()

    // Sideways movement
    sideVector.setFromMatrixColumn(yawObject.current.matrix, 0)

    // Same for side vector - in flying mode, allow Y component
    if (!flyingModeRef.current) {
      sideVector.y = 0
    }

    sideVector.normalize()

    // Apply movement based on keys
    const moveVector = new THREE.Vector3(0, 0, 0)

    if (keysRef.current.ArrowUp || keysRef.current.w) moveVector.add(direction)
    if (keysRef.current.ArrowDown || keysRef.current.s) moveVector.sub(direction)
    if (keysRef.current.ArrowLeft || keysRef.current.a) moveVector.sub(sideVector)
    if (keysRef.current.ArrowRight || keysRef.current.d) moveVector.add(sideVector)

    // Flying movement with Space and Shift - increased vertical speed
    if (flyingModeRef.current) {
      if (keysRef.current.Space) moveVector.y += 1.5 // Faster upward movement
      if (keysRef.current.ShiftLeft) moveVector.y -= 1.5 // Faster downward movement
    }

    // Normalize movement vector if moving diagonally
    if (moveVector.length() > 0) {
      moveVector.normalize().multiplyScalar(flyingModeRef.current ? flyingSpeed : moveSpeed)
    }

    // Movement joystick
    if (moveJoystickRef.current && (moveJoystickRef.current.x !== 0 || moveJoystickRef.current.y !== 0)) {
      const joystickDirection = new THREE.Vector3(moveJoystickRef.current.x, 0, -moveJoystickRef.current.y)
      joystickDirection.applyQuaternion(yawObject.current.quaternion)

      // Same for joystick - in flying mode, preserve Y direction
      if (!flyingModeRef.current) {
        joystickDirection.y = 0
      }

      joystickDirection.normalize().multiplyScalar(flyingModeRef.current ? flyingSpeed : moveSpeed)
      moveVector.add(joystickDirection)
    }

    // Apply damping to current velocity for smoother movement
    currentVelocity.current.x = currentVelocity.current.x * movementDamping + moveVector.x * (1 - movementDamping)
    currentVelocity.current.z = currentVelocity.current.z * movementDamping + moveVector.z * (1 - movementDamping)

    // Add Y velocity for flying mode
    if (flyingModeRef.current) {
      currentVelocity.current.y = currentVelocity.current.y * movementDamping + moveVector.y * (1 - movementDamping)
    } else {
      currentVelocity.current.y = 0 // Reset Y velocity when not in flying mode
    }

    // Apply movement with collision detection
    if (currentVelocity.current.length() > 0.001) {
      // Calculate new position
      const newPosition = yawObject.current.position.clone()

      // Try X movement
      if (Math.abs(currentVelocity.current.x) > 0.001) {
        const xDirection = new THREE.Vector3(Math.sign(currentVelocity.current.x), 0, 0)
        if (!checkCollision(newPosition, xDirection)) {
          newPosition.x += currentVelocity.current.x
        } else {
          currentVelocity.current.x = 0 // Stop X movement on collision
        }
      }

      // Try Z movement
      if (Math.abs(currentVelocity.current.z) > 0.001) {
        const zDirection = new THREE.Vector3(0, 0, Math.sign(currentVelocity.current.z))
        if (!checkCollision(newPosition, zDirection)) {
          newPosition.z += currentVelocity.current.z
        } else {
          currentVelocity.current.z = 0 // Stop Z movement on collision
        }
      }

      // Apply Y movement directly when flying (no collision check needed for up/down)
      if (flyingModeRef.current && Math.abs(currentVelocity.current.y) > 0.001) {
        newPosition.y += currentVelocity.current.y
      }

      // Enforce room boundaries
      enforceRoomBounds(newPosition)

      // Apply the new position
      yawObject.current.position.copy(newPosition)
    }

    // Horizontal rotation with 'A' and 'D' keys
    if (keysRef.current.KeyA) yawObject.current.rotation.y += rotationSpeed * 10
    if (keysRef.current.KeyD) yawObject.current.rotation.y -= rotationSpeed * 10

    // Mouse rotation - only affect yaw (horizontal) with x movement
    // and pitch (vertical) with y movement
    if (mouseRef.current) {
      // Horizontal rotation (around y-axis) - full 360 degrees
      yawObject.current.rotation.y -= mouseRef.current.x * rotationSpeed * 2 // Increased sensitivity

      // Vertical rotation (around x-axis)
      pitchObject.current.rotation.x -= mouseRef.current.y * rotationSpeed * 2 // Increased sensitivity

      // Limit vertical rotation to prevent flipping
      pitchObject.current.rotation.x = Math.max(
        -Math.PI / 2 + 0.1,
        Math.min(Math.PI / 2 - 0.1, pitchObject.current.rotation.x),
      )

      // Reset mouse movement
      mouseRef.current.x = 0
      mouseRef.current.y = 0
    }

    // Rotation joystick (dedicated for horizontal rotation)
    if (rotateJoystickRef.current && rotateJoystickRef.current.x !== 0) {
      yawObject.current.rotation.y -= rotateJoystickRef.current.x * joystickRotationSpeed
    }

    // Update camera position and rotation
    if (cameraRef.current) {
      cameraRef.current.position.copy(yawObject.current.position)
      cameraRef.current.rotation.copy(yawObject.current.rotation)
      cameraRef.current.rotateX(pitchObject.current.rotation.x)
    }
  }, [
    cameraRef,
    keysRef,
    moveJoystickRef,
    rotateJoystickRef,
    mouseRef,
    playerHeight,
    checkCollision,
    enforceRoomBounds,
    flyingModeRef,
  ])

  // Save and restore position from localStorage
  const savePosition = useCallback(() => {
    if (yawObject.current) {
      const state = {
        position: {
          x: yawObject.current.position.x,
          y: yawObject.current.position.y,
          z: yawObject.current.position.z,
        },
        rotation: {
          y: yawObject.current.rotation.y,
        },
        pitch: {
          x: pitchObject.current.rotation.x,
        },
      }
      localStorage.setItem("galleryPlayerState", JSON.stringify(state))
    }
  }, [])

  const loadPosition = useCallback(() => {
    const savedState = localStorage.getItem("galleryPlayerState")
    if (savedState) {
      try {
        const state = JSON.parse(savedState)
        yawObject.current.position.set(state.position.x, state.position.y, state.position.z)
        yawObject.current.rotation.y = state.rotation.y
        pitchObject.current.rotation.x = state.pitch.x
      } catch (e) {
        console.error("Failed to restore player position:", e)
      }
    }
  }, [])

  // Return the movement functions and objects
  return {
    move,
    yawObject,
    savePosition,
    loadPosition,
  }
}
