import React from 'react';
import { Edges, Html } from '@react-three/drei';
import { EspNodeState } from '../../types/simulation';
import { fmt } from '../../utils/physics';

interface Monitor3DProps {
  position: [number, number, number];
  nodes: EspNodeState[];
  piOnline: boolean;
  onOpenDashboard: () => void;
}

export const Monitor3D: React.FC<Monitor3DProps> = ({
  position,
  nodes,
  piOnline,
  onOpenDashboard,
}) => {
  return (
    <group position={position} rotation={[0, -0.45, 0]}>
      {/* Orange concentric signal rings like the reference screenshot */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]}>
        <ringGeometry args={[1.0, 1.08, 48]} />
        <meshBasicMaterial color="#EA580C" transparent opacity={0.8} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]}>
        <ringGeometry args={[0.78, 0.83, 48]} />
        <meshBasicMaterial color="#EA580C" transparent opacity={0.45} />
      </mesh>

      {/* Stand base */}
      <mesh position={[0, 0.06, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.92, 0.1, 0.56]} />
        <meshStandardMaterial color="#334155" roughness={0.5} />
        <Edges color="#0F172A" threshold={15} />
      </mesh>

      {/* Tablet / Monitor Frame */}
      <mesh position={[0, 0.82, 0]} castShadow>
        <boxGeometry args={[1.05, 1.42, 0.1]} />
        <meshStandardMaterial color="#1E293B" roughness={0.35} />
        <Edges color="#0F172A" threshold={15} />
      </mesh>

      {/* Live Embedded Screen (iot-server.local) */}
      <Html
        transform
        position={[0, 0.82, 0.056]}
        scale={0.145}
        occlude={false}
        zIndexRange={[10, 0]}
      >
        <div
          onClick={onOpenDashboard}
          className="h-[340px] w-[245px] cursor-pointer select-none overflow-hidden rounded-lg bg-[#FAF5EC] p-3 text-slate-800 shadow-inner ring-1 ring-slate-300"
        >
          {/* Browser bar */}
          <div className="mx-auto mb-2 w-fit rounded-full bg-[#EAE3D5] px-3 py-0.5 font-mono text-[10px] font-semibold text-slate-600">
            iot-server.local
          </div>
          <div className="text-center text-xs font-extrabold tracking-wide text-slate-800">
            GSP MONITOR
          </div>

          {!piOnline ? (
            <div className="mt-14 text-center text-xs font-medium text-red-600">
              Mất kết nối Server DN.
              <div className="mt-1 text-[10px] text-slate-500">
                Các ESP32 đang lưu đệm Flash...
              </div>
            </div>
          ) : (
            <div className="mt-2.5 space-y-2">
              {nodes.map((n) => (
                <div
                  key={n.id}
                  className="rounded-md border border-slate-200 bg-white px-2.5 py-1.5 shadow-sm"
                >
                  <div className="flex items-center justify-between text-[10px] font-bold">
                    <span>{n.name}</span>
                    <span
                      className={
                        n.activeRoute.startsWith('mesh:')
                          ? 'text-orange-600'
                          : 'text-emerald-600'
                      }
                    >
                      {n.activeRoute.startsWith('mesh:') ? 'MESH' : 'DIRECT'}
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-baseline justify-between font-mono text-xs">
                    <span className="font-bold text-sky-700">{fmt(n.currentTemp, 1)}°C</span>
                    <span className="font-semibold text-teal-700">{fmt(n.currentRh, 1)}%</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="mt-3 text-center text-[10px] font-semibold text-orange-600 underline">
            Nhấn để mở Dashboard đầy đủ →
          </div>
        </div>
      </Html>

      {/* Floating Pill Label */}
      <Html position={[0.62, 1.65, 0]} center distanceFactor={9.5} zIndexRange={[10, 0]}>
        <div
          onClick={onOpenDashboard}
          className="cursor-pointer select-none whitespace-nowrap rounded-full border border-slate-300 bg-white/95 px-2.5 py-1 text-[11px] font-bold text-slate-800 shadow-md"
        >
          <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-orange-500" />
          MÀN HÌNH DASHBOARD
        </div>
      </Html>
    </group>
  );
};
