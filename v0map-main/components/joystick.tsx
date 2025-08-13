"use client"

import { useEffect, useRef, useState, useCallback } from "react"

interface ControllerState {
  buttons: boolean[]
  axes: number[]
  connected: boolean
}

interface EnhancedControllerProps {
  onMove: (x: number, y: number) => void
  onRotate: (x: number, y: number) => void
  onButtonPress: (buttonIndex: number) => void
  onMouseMove?: (x: number, y: number) => void
  onMouseClick?: () => void
  onKeyboardToggle?: (active: boolean) => void
}

export function EnhancedController({
  onMove,
  onRotate,
  onButtonPress,
  onMouseMove,
  onMouseClick,
  onKeyboardToggle,
}: EnhancedControllerProps) {
  const [controllerState, setControllerState] = useState<ControllerState>({
    buttons: [],
    axes: [],
    connected: false,
  })
  const [mouseEnabled, setMouseEnabled] = useState(false)
  const [keyboardEnabled, setKeyboardEnabled] = useState(false)
  const animationFrameRef = useRef<number>()
  const lastAxesRef = useRef<number[]>([])
  const lastButtonsRef = useRef<boolean[]>([])

  const pollController = useCallback(() => {
    const gamepads = navigator.getGamepads()
    const gamepad = gamepads[0] // Use first connected gamepad

    if (gamepad) {
      const newButtons = Array.from(gamepad.buttons).map((button) => button.pressed)
      const newAxes = Array.from(gamepad.axes)

      // Check for button state changes
      newButtons.forEach((pressed, index) => {
        const wasPressed = lastButtonsRef.current[index] || false
        if (pressed && !wasPressed) {
          handleButtonPress(index)
        }
      })

      // Handle movement (left stick)
      const leftStickX = newAxes[0] || 0
      const leftStickY = newAxes[1] || 0
      if (Math.abs(leftStickX) > 0.1 || Math.abs(leftStickY) > 0.1) {
        onMove(leftStickX, -leftStickY) // Invert Y axis
      }

      // Handle rotation (right stick)
      const rightStickX = newAxes[2] || 0
      const rightStickY = newAxes[3] || 0
      if (Math.abs(rightStickX) > 0.1 || Math.abs(rightStickY) > 0.1) {
        onRotate(rightStickX, -rightStickY) // Invert Y axis
      }

      if (mouseEnabled && onMouseMove) {
        const sensitivity = 5
        onMouseMove(rightStickX * sensitivity, rightStickY * sensitivity)
      }

      const rightTrigger = newAxes[5] || 0 // RT
      const leftTrigger = newAxes[4] || 0 // LT

      // RT to enable/disable mouse (threshold-based)
      if (rightTrigger > 0.5 && !mouseEnabled) {
        setMouseEnabled(true)
        console.log("Mouse enabled via RT")
      } else if (rightTrigger < 0.1 && mouseEnabled) {
        setMouseEnabled(false)
        console.log("Mouse disabled")
      }

      // LT to enable/disable keyboard
      if (leftTrigger > 0.5 && !keyboardEnabled) {
        setKeyboardEnabled(true)
        onKeyboardToggle?.(true)
        console.log("Keyboard enabled via LT")
      } else if (leftTrigger < 0.1 && keyboardEnabled) {
        setKeyboardEnabled(false)
        onKeyboardToggle?.(false)
        console.log("Keyboard disabled")
      }

      setControllerState({
        buttons: newButtons,
        axes: newAxes,
        connected: true,
      })

      lastButtonsRef.current = newButtons
      lastAxesRef.current = newAxes
    } else {
      setControllerState((prev) => ({ ...prev, connected: false }))
      setMouseEnabled(false)
      setKeyboardEnabled(false)
    }

    animationFrameRef.current = requestAnimationFrame(pollController)
  }, [onMove, onRotate, onMouseMove, onKeyboardToggle, mouseEnabled, keyboardEnabled])

  const handleButtonPress = useCallback(
    (buttonIndex: number) => {
      console.log(`Controller button ${buttonIndex} pressed`)

      switch (buttonIndex) {
        case 0: // A button
          if (mouseEnabled && onMouseClick) {
            onMouseClick()
            console.log("Mouse click via A button")
          } else {
            onButtonPress(buttonIndex) // Default behavior when mouse not enabled
          }
          break
        case 1: // B button
        case 2: // X button
        case 3: // Y button
        case 4: // Left shoulder
        case 5: // Right shoulder
        case 6: // Left trigger button
        case 7: // Right trigger button
        case 8: // Back/Select
        case 9: // Start/Menu
        case 10: // Left stick click
        case 11: // Right stick click
          onButtonPress(buttonIndex)
          break
        default:
          onButtonPress(buttonIndex)
          break
      }
    },
    [onButtonPress, onMouseClick, mouseEnabled],
  )

  useEffect(() => {
    // Check for gamepad support
    if (!navigator.getGamepads) {
      console.warn("Gamepad API not supported")
      return
    }

    // Start polling
    animationFrameRef.current = requestAnimationFrame(pollController)

    // Listen for gamepad connection events
    const handleGamepadConnected = (e: GamepadEvent) => {
      console.log("Gamepad connected:", e.gamepad.id)
    }

    const handleGamepadDisconnected = (e: GamepadEvent) => {
      console.log("Gamepad disconnected:", e.gamepad.id)
      setControllerState((prev) => ({ ...prev, connected: false }))
      setMouseEnabled(false)
      setKeyboardEnabled(false)
    }

    window.addEventListener("gamepadconnected", handleGamepadConnected)
    window.addEventListener("gamepaddisconnected", handleGamepadDisconnected)

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current)
      }
      window.removeEventListener("gamepadconnected", handleGamepadConnected)
      window.removeEventListener("gamepaddisconnected", handleGamepadDisconnected)
    }
  }, [pollController])

  return (
    <div className="fixed top-4 right-4 bg-black/80 text-white p-4 rounded-lg z-50">
      <div className="text-sm space-y-1">
        <div className={`flex items-center gap-2 ${controllerState.connected ? "text-green-400" : "text-red-400"}`}>
          <div className={`w-2 h-2 rounded-full ${controllerState.connected ? "bg-green-400" : "bg-red-400"}`} />
          Controller {controllerState.connected ? "Connected" : "Disconnected"}
        </div>

        {controllerState.connected && (
          <>
            <div className={`text-xs ${mouseEnabled ? "text-blue-400" : "text-gray-400"}`}>
              Mouse: {mouseEnabled ? "ON (RT held)" : "OFF"}
            </div>
            <div className={`text-xs ${keyboardEnabled ? "text-yellow-400" : "text-gray-400"}`}>
              Keyboard: {keyboardEnabled ? "ON (LT held)" : "OFF"}
            </div>
            <div className="text-xs text-gray-300 mt-2">A: Mouse Click | RT: Mouse Mode | LT: Keyboard</div>
          </>
        )}
      </div>
    </div>
  )
}
