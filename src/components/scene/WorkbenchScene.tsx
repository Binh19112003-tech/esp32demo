import React from 'react';
import { Canvas } from '@react-three/fiber';
import { Grid, OrbitControls } from '@react-three/drei';
import { EspNodeId, EspNodeState, PacketVisual, PowerMode } from '../../types/simulation';
import { Esp32Node3D } from './Esp32Node3D';
import { RaspberryPi3D } from './RaspberryPi3D';
import { Monitor3D } from './Monitor3D';
import { NetworkLinks3D } from './NetworkLinks3D';
import { MONITOR_POSITION, PI_POSITION } from '../../simulation/useSimulationEngine';

interface WorkbenchSceneProps {
  nodes: EspNodeState[];
  piOnline: boolean;
  powerMode: PowerMode;
  dbCount: number;
  packets: PacketVisual[];
  selectedNodeId: EspNodeId;
  onSelectNode: (id: EspNodeId) => void;
  onTogglePi: () => void;
  onOpenDashboard: () => void;
}

export const WorkbenchScene: React.FC<WorkbenchSceneProps> = ({
  nodes,
  piOnline,
  powerMode,
  dbCount,
  packets,
  selectedNodeId,
  onSelectNode,
  onTogglePi,
  onOpenDashboard,
}) => {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: [7.8, 7.2, 8.6], fov: 32, near: 0.1, far: 100 }}
      className="h-full w-full"
    >
      <color attach="background" args={['#FAF5EC']} />

      {/* Crisp Studio Lighting */}
      <ambientLight intensity={0.85} />
      <directionalLight
        position={[8, 12, 6]}
        intensity={1.15}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={1}
        shadow-camera-far={30}
        shadow-camera-left={-8}
        shadow-camera-right={8}
        shadow-camera-top={8}
        shadow-camera-bottom={-8}
      />
      <directionalLight position={[-6, 6, -4]} intensity={0.35} />

      {/* Warm Isometric Grid Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 0]} receiveShadow>
        <planeGeometry args={[40, 40]} />
        <shadowMaterial transparent opacity={0.12} />
      </mesh>
      <Grid
        position={[0, 0, 0]}
        args={[28, 28]}
        cellSize={0.75}
        cellThickness={0.7}
        cellColor="#E6DEC8"
        sectionSize={3}
        sectionThickness={1.2}
        sectionColor="#D6CCB0"
        fadeDistance={24}
        fadeStrength={1}
      />

      {/* 3x ESP32 Thermo-Hygrometer Nodes */}
      {nodes.map((node) => (
        <Esp32Node3D
          key={node.id}
          node={node}
          powerMode={powerMode}
          selected={selectedNodeId === node.id}
          onSelect={() => onSelectNode(node.id)}
        />
      ))}

      {/* 1x Raspberry Pi Gateway */}
      <RaspberryPi3D
        position={PI_POSITION}
        piOnline={piOnline && powerMode !== 'blackout'}
        dbCount={dbCount}
        onTogglePi={onTogglePi}
      />

      {/* 1x Interactive Dashboard Screen */}
      <Monitor3D
        position={MONITOR_POSITION}
        nodes={nodes}
        piOnline={piOnline && powerMode !== 'blackout'}
        onOpenDashboard={onOpenDashboard}
      />

      {/* Network & Mesh Links + Animated Packets */}
      <NetworkLinks3D
        nodes={nodes}
        piOnline={piOnline}
        powerMode={powerMode}
        packets={packets}
      />

      <OrbitControls
        enableDamping
        dampingFactor={0.08}
        minPolarAngle={0.35}
        maxPolarAngle={Math.PI / 2.25}
        minDistance={5}
        maxDistance={18}
        target={[0, 0.25, 0.2]}
      />
    </Canvas>
  );
};
