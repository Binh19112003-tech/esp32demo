import React, { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { Edges, Html, Line } from '@react-three/drei';
import * as THREE from 'three';
import { EspNodeState, PowerMode, tonCua, vuotNguongCua } from '../../types/simulation';
import { fmt } from '../../utils/physics';

interface Esp32Node3DProps {
  node: EspNodeState;
  powerMode: PowerMode;
  selected: boolean;
  onSelect: () => void;
}

export const Esp32Node3D: React.FC<Esp32Node3DProps> = ({
  node,
  powerMode,
  selected,
  onSelect,
}) => {
  const ringRef = useRef<THREE.Mesh>(null);
  const beaconRef = useRef<THREE.Mesh>(null);
  const buzzerWaveRef = useRef<THREE.Mesh>(null);
  const doorPivotRef = useRef<THREE.Group>(null);
  const ledRef = useRef<THREE.MeshBasicMaterial>(null);

  const isMesh = node.activeRoute.startsWith('mesh:');
  const isOffline = node.activeRoute === 'offline';
  const isBlackout = powerMode === 'blackout' || !node.powerOn;
  const mauLed = isBlackout ? '#334155' : isOffline ? '#EF4444' : isMesh ? '#F97316' : '#10B981';
  const ledNhayDo = vuotNguongCua(node) && !isBlackout;

  useFrame(({ clock }) => {
    const t = clock.getElapsedTime();
    // LED trạng thái: vượt ngưỡng -> nhấp nháy đỏ ~2.5 lần/giây
    ledRef.current?.color.set(ledNhayDo ? (Math.floor(t * 5) % 2 ? '#EF4444' : '#450A0A') : mauLed);
    if (doorPivotRef.current) {
      const targetAngle = node.doorOpen ? -Math.PI * 0.58 : 0;
      doorPivotRef.current.rotation.y = THREE.MathUtils.lerp(
        doorPivotRef.current.rotation.y,
        targetAngle,
        0.12
      );
    }
    if (ringRef.current && !isBlackout) {
      const scale = 1 + Math.sin(t * 3) * 0.06;
      ringRef.current.scale.set(scale, scale, 1);
    }
    if (beaconRef.current && isOffline && !isBlackout) {
      const s = 1 + ((t * 0.9) % 1) * 1.3;
      beaconRef.current.scale.set(s, s, 1);
      const mat = beaconRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = (1 - ((t * 0.9) % 1)) * 0.65;
    }
    if (buzzerWaveRef.current && node.buzzerActive && !isBlackout) {
      const s = 1 + ((t * 2.5) % 1) * 1.4;
      buzzerWaveRef.current.scale.set(s, s, 1);
      const mat = buzzerWaveRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = 1 - ((t * 2.5) % 1);
    }
  });

  const ringColor = isBlackout
    ? '#64748B'
    : isOffline
      ? '#EF4444'
      : isMesh
        ? '#EA580C'
        : '#0EA5E9';

  const statusDotColor = isBlackout
    ? 'bg-slate-400'
    : isOffline
      ? 'bg-red-500'
      : isMesh
        ? 'bg-orange-500'
        : 'bg-emerald-500';

  return (
    <group position={node.position} onClick={(e) => { e.stopPropagation(); onSelect(); }}>
      {/* Concentric signal ring on floor */}
      <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]}>
        <ringGeometry args={[1.08, 1.15, 48]} />
        <meshBasicMaterial color={ringColor} transparent opacity={isBlackout ? 0.25 : 0.75} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}>
        <ringGeometry args={[0.88, 0.92, 48]} />
        <meshBasicMaterial color={ringColor} transparent opacity={isBlackout ? 0.15 : 0.35} />
      </mesh>
      {/* Expanding radar/beacon wave when network is down (searching for nearest node / Pi) */}
      {isOffline && !isBlackout && (
        <mesh ref={beaconRef} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.016, 0]}>
          <ringGeometry args={[1.15, 1.24, 48]} />
          <meshBasicMaterial color="#F59E0B" transparent opacity={0.6} />
        </mesh>
      )}

      {/* Selection highlight */}
      {selected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
          <circleGeometry args={[1.25, 48]} />
          <meshBasicMaterial color="#EA580C" transparent opacity={0.12} />
        </mesh>
      )}

      {/* White mini-workbench base / enclosure */}
      <mesh position={[0, 0.08, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.65, 0.14, 1.35]} />
        <meshStandardMaterial color="#F8FAFC" roughness={0.6} />
        <Edges color="#1E293B" threshold={15} />
      </mesh>

      {/* Transparent Room / Cold Cabinet Walls + Animated Hinged Door */}
      <group position={[0, 0.15, 0]}>
        {/* Back wall */}
        <mesh position={[0, 0.48, -0.66]}>
          <boxGeometry args={[1.66, 0.96, 0.03]} />
          <meshStandardMaterial
            color={node.id === 'esp-3' ? '#FEF3C7' : '#E0F2FE'}
            transparent
            opacity={0.22}
            roughness={0.2}
          />
          <Edges color={node.doorOpen ? '#F59E0B' : '#94A3B8'} threshold={15} />
        </mesh>
        {/* Left & Right glass walls */}
        <mesh position={[-0.82, 0.48, 0]}>
          <boxGeometry args={[0.03, 0.96, 1.32]} />
          <meshStandardMaterial
            color={node.id === 'esp-3' ? '#FEF3C7' : '#E0F2FE'}
            transparent
            opacity={0.18}
            roughness={0.2}
          />
          <Edges color="#94A3B8" threshold={15} />
        </mesh>
        <mesh position={[0.82, 0.48, 0]}>
          <boxGeometry args={[0.03, 0.96, 1.32]} />
          <meshStandardMaterial
            color={node.id === 'esp-3' ? '#FEF3C7' : '#E0F2FE'}
            transparent
            opacity={0.18}
            roughness={0.2}
          />
          <Edges color="#94A3B8" threshold={15} />
        </mesh>

        {/* Hinged Front Door (pivots from left front edge) */}
        <group ref={doorPivotRef} position={[-0.81, 0.48, 0.66]}>
          <mesh position={[0.81, 0, 0]}>
            <boxGeometry args={[1.62, 0.92, 0.03]} />
            <meshStandardMaterial
              color={node.doorOpen ? '#FDE68A' : '#BAE6FD'}
              transparent
              opacity={node.doorOpen ? 0.35 : 0.24}
              roughness={0.15}
            />
            <Edges color={node.doorOpen ? '#D97706' : '#0284C7'} threshold={15} />
          </mesh>
          {/* Door Handle */}
          <mesh position={[1.48, 0, 0.03]}>
            <boxGeometry args={[0.06, 0.22, 0.04]} />
            <meshStandardMaterial color={node.doorOpen ? '#D97706' : '#334155'} />
          </mesh>
        </group>
      </group>

      {/* ESP32-2432S028R (Yellow Display / CYD) PCB */}
      <group position={[-0.28, 0.22, -0.06]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[0.84, 0.06, 1.12]} />
          <meshStandardMaterial color="#EAB308" roughness={0.4} />
          <Edges color="#1E293B" threshold={15} />
        </mesh>

        {/* TFT 2.8" Display Bezel */}
        <mesh position={[0, 0.05, 0]} castShadow>
          <boxGeometry args={[0.72, 0.04, 0.96]} />
          <meshStandardMaterial color="#0F172A" roughness={0.3} />
          <Edges color="#1E293B" threshold={15} />
        </mesh>

        {/* TFT Screen Glowing Face (Matches real ESP01 screen) */}
        <mesh position={[0, 0.072, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.64, 0.86]} />
          <meshBasicMaterial color={isBlackout ? '#090D16' : '#0B0F19'} />
        </mesh>

        {/* Live Embedded TFT 2.8" UI matching real ESP01 photo */}
        {!isBlackout && (
          <Html
            transform
            position={[0, 0.076, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            scale={0.072}
            zIndexRange={[10, 0]}
          >
            <div className="pointer-events-none h-[440px] w-[330px] select-none overflow-hidden rounded bg-[#0B0F19] font-sans text-white">
              {/* Blue Header Bar */}
              <div className="bg-[#1D4ED8] py-2 text-center text-base font-extrabold tracking-wide text-white">
                NHIET AM KE - {node.maNode}
              </div>

              {/* 2 Metric Boxes: NHIET DO & DO AM */}
              <div className="grid grid-cols-2 gap-2.5 p-3">
                <div className="flex h-[250px] flex-col items-center justify-between rounded-lg border-2 border-red-500/80 bg-[#111827] p-3">
                  <div className="text-sm font-bold tracking-wider text-red-400">NHIET DO</div>
                  <div className="font-mono text-5xl font-extrabold text-white">
                    {fmt(node.currentTemp, 1)}
                  </div>
                  <div className="text-xs font-semibold text-slate-400">do C</div>
                </div>
                <div className="flex h-[250px] flex-col items-center justify-between rounded-lg border-2 border-sky-400/80 bg-[#111827] p-3">
                  <div className="text-sm font-bold tracking-wider text-sky-300">DO AM</div>
                  <div className="font-mono text-5xl font-extrabold text-white">
                    {fmt(node.currentRh, 0)}
                  </div>
                  <div className="text-xs font-semibold text-slate-400">%</div>
                </div>
              </div>

              {/* Footer WiFi + API/Flash Status */}
              <div className="px-3 pt-1">
                <div className="font-mono text-xs text-lime-400">
                  {node.softApActive
                    ? `AP: ${node.maNode}_RESCUE_AP`
                    : `WiFi: ${isOffline ? 'MAT KET NOI' : node.ipLive ?? `192.168.1.${100 + Number(node.maNode.slice(-1))}`}`}
                </div>
                <div
                  className={`mt-1 text-lg font-bold ${
                    isOffline ? 'text-amber-400' : isMesh ? 'text-orange-400' : 'text-lime-400'
                  }`}
                >
                  {isOffline
                    ? `Ton: ${tonCua(node)} (Flash)`
                    : isMesh
                      ? `Mesh OK | Ton: ${tonCua(node)}`
                      : `Da nhan | Ton: ${tonCua(node)}`}
                </div>
              </div>
            </div>
          </Html>
        )}

        {/* USB Port */}
        <mesh position={[0, 0.04, 0.54]} castShadow>
          <boxGeometry args={[0.18, 0.06, 0.14]} />
          <meshStandardMaterial color="#94A3B8" metalness={0.7} roughness={0.2} />
          <Edges color="#1E293B" threshold={15} />
        </mesh>

        {/* Status LED on ESP32 */}
        <mesh position={[0.32, 0.05, 0.46]} scale={ledNhayDo ? 1.8 : 1}>
          <boxGeometry args={[0.06, 0.03, 0.06]} />
          <meshBasicMaterial ref={ledRef} color={mauLed} />
        </mesh>
      </group>

      {/* SHT31-D / SHT4x Sensor Module */}
      <group position={[0.44, 0.22, -0.25]}>
        {/* Sensor Breakout PCB */}
        <mesh castShadow>
          <boxGeometry args={[0.34, 0.05, 0.42]} />
          <meshStandardMaterial color="#0284C7" roughness={0.4} />
          <Edges color="#1E293B" threshold={15} />
        </mesh>
        {/* PTFE Protective Cap / Sensor Element */}
        <mesh position={[0, 0.07, -0.04]} castShadow>
          <cylinderGeometry args={[0.1, 0.1, 0.12, 16]} />
          <meshStandardMaterial
            color={node.heaterTesting ? '#FB923C' : '#F1F5F9'}
            emissive={node.heaterTesting ? '#EA580C' : '#000000'}
            emissiveIntensity={node.heaterTesting ? 0.8 : 0}
            roughness={0.4}
          />
          <Edges color="#1E293B" threshold={15} />
        </mesh>
      </group>

      {/* Piezo Buzzer */}
      <group position={[0.44, 0.24, 0.34]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.15, 0.15, 0.14, 24]} />
          <meshStandardMaterial
            color={node.buzzerActive ? '#DC2626' : '#334155'}
            emissive={node.buzzerActive ? '#EF4444' : '#000000'}
            emissiveIntensity={node.buzzerActive ? 0.6 : 0}
            roughness={0.4}
          />
          <Edges color="#0F172A" threshold={15} />
        </mesh>
        {/* Buzzer sound hole */}
        <mesh position={[0, 0.072, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.04, 16]} />
          <meshBasicMaterial color="#0F172A" />
        </mesh>
        {/* Buzzer alarm wave */}
        {node.buzzerActive && (
          <mesh ref={buzzerWaveRef} position={[0, 0.1, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.18, 0.22, 32]} />
            <meshBasicMaterial color="#EF4444" transparent opacity={0.9} />
          </mesh>
        )}
      </group>

      {/* Colored I2C / Power Jumper Wires */}
      <Line
        points={[
          [0.01, 0.24, -0.15],
          [0.18, 0.34, -0.22],
          [0.32, 0.25, -0.25],
        ]}
        color="#EF4444"
        lineWidth={2.2}
      />
      <Line
        points={[
          [0.01, 0.24, -0.05],
          [0.18, 0.32, -0.12],
          [0.32, 0.25, -0.18],
        ]}
        color="#F59E0B"
        lineWidth={2.2}
      />
      <Line
        points={[
          [0.01, 0.24, 0.25],
          [0.2, 0.32, 0.3],
          [0.32, 0.25, 0.34],
        ]}
        color="#3B82F6"
        lineWidth={2.2}
      />

      {/* Floating Pill Label + Mini Live Telemetry */}
      <Html position={[0, 0.85, 0]} center distanceFactor={9.5} zIndexRange={[10, 0]}>
        <div
          onClick={onSelect}
          className={`relative cursor-pointer select-none whitespace-nowrap rounded-xl border px-2.5 py-1.5 shadow-md transition-all ${
            selected
              ? 'border-orange-500 bg-white ring-2 ring-orange-400/50'
              : 'border-slate-300 bg-white/95 hover:border-slate-400'
          }`}
        >
          {/* Vượt ngưỡng: viền đỏ nhấp nháy quanh thẻ (chữ không bị mờ theo) */}
          {vuotNguongCua(node) && (
            <span className="pointer-events-none absolute -inset-1 animate-nhay-manh rounded-xl bg-red-500/15 shadow-[0_0_16px_4px_rgba(220,38,38,.8)] ring-4 ring-red-600" />
          )}
          <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-tight text-slate-800">
            <span className={`inline-block h-2 w-2 rounded-full ${statusDotColor}`} />
            <span>{node.maNode}</span>
            <span className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[9px] font-semibold text-slate-600">
              {node.sensorModel}
            </span>
            {vuotNguongCua(node) && (
              <span className="relative ml-auto flex h-3 w-3" role="img" aria-label="Vượt ngưỡng">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
                <span className="relative inline-flex h-3 w-3 animate-nhay-manh rounded-full bg-red-600" />
              </span>
            )}
          </div>
          <div className="mt-0.5 flex items-center gap-2 font-mono text-[10px] text-slate-700">
            <span className={node.buzzerActive ? 'font-bold text-red-600' : 'font-semibold text-sky-700'}>
              {fmt(node.currentTemp, 1)}°C
            </span>
            <span className="text-slate-300">|</span>
            <span className="font-semibold text-teal-700">{fmt(node.currentRh, 1)}%</span>
            {tonCua(node) > 0 && (
              <span className="rounded bg-amber-100 px-1 text-[9px] font-bold text-amber-800">
                Ton: {tonCua(node)}
              </span>
            )}
          </div>
          {node.doorOpen && (
            <div className="mt-0.5 text-[9px] font-bold text-amber-700">
              🚪 Đang mở cửa ({node.doorOpenedSec}s)
            </div>
          )}
          {node.softWarning && !node.alarmConfirmed && (
            <div className="mt-0.5 text-[9px] font-bold text-amber-600">
              ⏳ Vượt ngưỡng {Math.floor(node.excursionSeconds / 60)}p{node.excursionSeconds % 60}s (Chưa báo giả)
            </div>
          )}
          {node.alarmConfirmed && (
            <div className="mt-0.5 text-[9px] font-extrabold text-red-600">
              🚨 BÁO ĐỘNG THẬT (Vượt liên tục)
            </div>
          )}
          {isBlackout ? (
            <div className="mt-0.5 text-[9px] font-bold text-slate-500">
              ⚡ Sập nguồn (Flash giữ {tonCua(node)} bản ghi)
            </div>
          ) : isMesh ? (
            <div className="mt-0.5 text-[9px] font-semibold text-orange-600">
              ↪ Mesh qua {node.activeRoute.replace('mesh:', '').toUpperCase()}
            </div>
          ) : isOffline ? (
            <div className="mt-0.5 text-[9px] font-semibold text-red-600">
              {node.softApActive
                ? `📶 SoftAP: ${node.maNode}_RESCUE_AP`
                : '📡 Dò tìm mạng & Lưu Flash'}
            </div>
          ) : null}
          {powerMode === 'ups' && (
            <div className="mt-0.5 text-[9px] font-bold text-amber-600">🔋 Đang chạy Pin UPS</div>
          )}
        </div>
      </Html>
    </group>
  );
};
