"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { Label } from "@/components/ui/label"
import { Users, MessageSquare, Video, UserPlus } from "lucide-react"
import type { NPCData } from "./npc"
import { CustomNPCManager } from "./custom-npc-manager"

// Update the NPCControlsProps interface to add the new functions
interface NPCControlsProps {
  npcs: NPCData[]
  activeNpcs: Set<number>
  onToggleNpc: (id: number) => void
  onToggleAll: (active: boolean) => void
  onCallMeeting: () => boolean
  onOpenAllStreamlit: () => void
  onAddNPC: (npc: NPCData) => void
  onRemoveNPC: (id: number) => void
  onReplaceNPC: (id: number, newData: NPCData) => void
  onEditNPC: (id: number, newName: string, newStreamlitUrl: string) => void
  onCallNPC: (id: number) => void
  onMakeCall: () => void // Add this line
  onBreakCall: () => void // Add this line
  isMeetingActive: boolean
  isAtTables: boolean // Add this line
  className?: string
}

// Update the function parameters to include the new props
export function NPCControls({
  npcs,
  activeNpcs,
  onToggleNpc,
  onToggleAll,
  onCallMeeting,
  onOpenAllStreamlit,
  onAddNPC,
  onRemoveNPC,
  onReplaceNPC,
  onEditNPC,
  onCallNPC,
  onMakeCall, // Add this line
  onBreakCall, // Add this line
  isMeetingActive,
  isAtTables, // Add this line
  className = "",
}: NPCControlsProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [showCustomNPCManager, setShowCustomNPCManager] = useState(false)

  const allActive = activeNpcs.size === npcs.length
  const someActive = activeNpcs.size > 0 && activeNpcs.size < npcs.length

  // Separate default NPCs (1-10) from custom NPCs (>10)
  const defaultNPCs = npcs.filter((npc) => npc.id <= 10)
  const customNPCs = npcs.filter((npc) => npc.id > 10)

  return (
    <div className={`fixed top-4 right-4 z-10 ${className}`}>
      <Button variant="secondary" onClick={() => setIsOpen(!isOpen)} className="mb-2 w-full">
        {isOpen ? "Hide NPC Controls" : "Show NPC Controls"}
      </Button>

      {isOpen && (
        <>
          {showCustomNPCManager ? (
            <CustomNPCManager
              npcs={npcs}
              onAddNPC={onAddNPC}
              onRemoveNPC={onRemoveNPC}
              onReplaceNPC={onReplaceNPC}
              onEditNPC={onEditNPC}
              onClose={() => setShowCustomNPCManager(false)}
            />
          ) : (
            <Card className="w-72 max-h-[80vh] overflow-y-auto">
              <CardHeader className="pb-2">
                <CardTitle className="text-lg flex justify-between items-center">
                  <span>NPC Controls</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setShowCustomNPCManager(true)}
                    title="Manage Custom NPCs"
                  >
                    <UserPlus className="h-4 w-4" />
                  </Button>
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="mb-4 pb-2 border-b">
                  <div className="flex items-center justify-between mb-3">
                    <Label htmlFor="all-npcs" className="font-bold">
                      All NPCs ({npcs.length})
                    </Label>
                    <Button
                      variant={allActive ? "destructive" : "default"}
                      size="sm"
                      onClick={() => onToggleAll(!allActive)}
                    >
                      {allActive ? "Remove All" : "Show All"}
                    </Button>
                  </div>

                  <div className="flex gap-2 mb-3">
                    <Button
                      variant={isMeetingActive ? "destructive" : "outline"}
                      size="sm"
                      className="flex-1"
                      onClick={onCallMeeting}
                    >
                      <Users className="mr-2 h-4 w-4" />
                      {isMeetingActive ? "End Meeting" : "Call Meeting"}
                    </Button>

                    <Button
                      variant={isAtTables ? "destructive" : "outline"}
                      size="sm"
                      className="flex-1"
                      onClick={isAtTables ? onBreakCall : onMakeCall}
                    >
                      <Video className="mr-2 h-4 w-4" />
                      {isAtTables ? "Break" : "Make Call"}
                    </Button>

                    <Button variant="outline" size="sm" className="flex-1" onClick={onOpenAllStreamlit}>
                      <Video className="mr-2 h-4 w-4" />
                      Open Streamlit
                    </Button>
                  </div>
                </div>

                {/* Default NPCs Section */}
                <div className="mb-4">
                  <h3 className="text-sm font-semibold mb-2">Default NPCs</h3>
                  <div className="space-y-3">
                    {defaultNPCs.map((npc) => (
                      <div key={npc.id} className="flex items-center justify-between">
                        <Label htmlFor={`npc-${npc.id}`} className="flex items-center gap-2">
                          <div className="w-3 h-3 rounded-full" style={{ backgroundColor: npc.color }} />
                          {npc.name}
                        </Label>
                        {/* In the Default NPCs Section, update the button group to include a Call button */}
                        {/* Replace the existing button group with this: */}
                        <div className="flex items-center gap-2">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => onCallNPC(npc.id)}
                            title="Call NPC"
                          >
                            <Users className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() => {
                              onOpenAllStreamlit()
                            }}
                          >
                            <MessageSquare className="h-4 w-4" />
                          </Button>
                          <Switch
                            id={`npc-${npc.id}`}
                            checked={activeNpcs.has(npc.id)}
                            onCheckedChange={() => onToggleNpc(npc.id)}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Custom NPCs Section */}
                {customNPCs.length > 0 && (
                  <div>
                    <h3 className="text-sm font-semibold mb-2">Custom NPCs</h3>
                    <div className="space-y-3">
                      {customNPCs.map((npc) => (
                        <div key={npc.id} className="flex items-center justify-between">
                          <Label htmlFor={`npc-${npc.id}`} className="flex items-center gap-2">
                            <div className="w-3 h-3 rounded-full" style={{ backgroundColor: npc.color }} />
                            {npc.name}
                          </Label>
                          {/* Do the same for the Custom NPCs Section */}
                          {/* Replace the existing button group with this: */}
                          <div className="flex items-center gap-2">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => onCallNPC(npc.id)}
                              title="Call NPC"
                            >
                              <Users className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => {
                                onOpenAllStreamlit()
                              }}
                            >
                              <MessageSquare className="h-4 w-4" />
                            </Button>
                            <Switch
                              id={`npc-${npc.id}`}
                              checked={activeNpcs.has(npc.id)}
                              onCheckedChange={() => onToggleNpc(npc.id)}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          )}
        </>
      )}
    </div>
  )
}
