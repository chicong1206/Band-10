import { useState } from 'react';
import {
  BellRing,
  Bluetooth,
  BluetoothConnected,
  BluetoothOff,
  Check,
  Radio,
  Send,
  Smartphone,
  Vibrate,
} from 'lucide-react';
import type {
  BleConnectionMode,
  BlePacketFrame,
  BleSyncSettings,
  MiBandOledConfig,
} from '../types/navigation';
import type { BleDeviceInfo } from '../utils/bluetooth';
import { formatDistanceVi } from '../utils/vietnamese';

interface BluetoothBridgeViewProps {
  bleMode: BleConnectionMode;
  deviceInfo: BleDeviceInfo | null;
  bleError: string | null;
  isWebBluetoothAvailable: boolean;
  bleSettings: BleSyncSettings;
  oledConfig: MiBandOledConfig;
  packetHistory: BlePacketFrame[];
  onConnectWebBluetooth: () => void;
  onStartDemoBleSync: () => void;
  onDisconnectBle: () => void;
  onUpdateBleSettings: (partial: Partial<BleSyncSettings>) => void;
  onUpdateOledConfig: (partial: Partial<MiBandOledConfig>) => void;
  onPushGoogleMapsNotification: (title: string, subtext: string) => void;
  onClearNotificationOverride: () => void;
  isNotificationOverrideActive: boolean;
}

const SAMPLE_GMAPS_NOTIFICATIONS = [
  {
    title: '150 m · Rẽ phải',
    subtext: 'vào Nguyễn Bỉnh Khiêm · Đến 14:22',
  },
  {
    title: '80 m · Vào vòng xoay, ra lối thứ 2',
    subtext: 'vào Đường Điện Biên Phủ · Đến 14:25',
  },
  {
    title: '450 m · Đi thẳng',
    subtext: 'trên Võ Văn Kiệt · Đến 14:30',
  },
  {
    title: '40 m · Rẽ trái',
    subtext: 'vào Phố đi bộ Nguyễn Huệ · Đến 14:18',
  },
  {
    title: '0 m · Đã đến nơi',
    subtext: 'Landmark 81, Bình Thạnh',
  },
];

export function BluetoothBridgeView({
  bleMode,
  deviceInfo,
  bleError,
  isWebBluetoothAvailable,
  bleSettings,
  oledConfig,
  packetHistory,
  onConnectWebBluetooth,
  onStartDemoBleSync,
  onDisconnectBle,
  onUpdateBleSettings,
  onUpdateOledConfig,
  onPushGoogleMapsNotification,
  onClearNotificationOverride,
  isNotificationOverrideActive,
}: BluetoothBridgeViewProps) {
  const [notifTitle, setNotifTitle] = useState('150 m · Rẽ phải');
  const [notifSubtext, setNotifSubtext] = useState('vào Lê Lợi · Đến 14:20');

  const handleSubmitNotification = (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifTitle.trim()) return;
    onPushGoogleMapsNotification(notifTitle, notifSubtext);
  };

  return (
    <div className="space-y-6">
      {/* Section 1: Bluetooth BLE Connection Header Card */}
      <section className="bg-[#11151C] border border-white/[0.08] rounded-2xl p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-lg font-semibold text-white">
              Kết nối Bluetooth LE với Xiaomi Mi Band 10
            </h2>
            <p className="text-sm text-slate-400 max-w-2xl">
              Đồng bộ trực tiếp chỉ đường và bản đồ vector thu gọn qua GATT Alert Notification
              (0x1811) & Xiaomi Band Service (0xFEE0) — đầy đủ tính năng như G-Navigation nhưng
              hoàn toàn miễn phí.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {bleMode === 'disconnected' ? (
              <>
                <button
                  type="button"
                  onClick={onConnectWebBluetooth}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 transition-colors whitespace-nowrap"
                >
                  <Bluetooth className="w-4 h-4" />
                  Quét Mi Band 10 thật (BLE)
                </button>
                <button
                  type="button"
                  onClick={onStartDemoBleSync}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium rounded-xl bg-[#1A202B] hover:bg-[#232B3A] text-slate-200 border border-white/10 transition-colors whitespace-nowrap"
                >
                  <Radio className="w-4 h-4 text-emerald-400" />
                  Bật đồng bộ mô phỏng
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onDisconnectBle}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-400/30 transition-colors whitespace-nowrap"
              >
                <BluetoothOff className="w-4 h-4" />
                Ngắt kết nối Bluetooth
              </button>
            )}
          </div>
        </div>

        {/* Connection Info Row */}
        <div className="mt-5 pt-5 border-t border-white/[0.07] grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs">
          <div>
            <div className="text-slate-500">Trạng thái kết nối</div>
            <div className="mt-1 font-medium text-slate-100 flex items-center gap-1.5">
              {bleMode === 'disconnected' ? (
                <span className="text-slate-400">Chưa kết nối</span>
              ) : (
                <>
                  <BluetoothConnected className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-300">
                    {bleMode === 'web-bluetooth'
                      ? 'Đã ghép đôi BLE trực tiếp'
                      : 'Đang đồng bộ thời gian thực (Mô phỏng)'}
                  </span>
                </>
              )}
            </div>
          </div>

          <div>
            <div className="text-slate-500">Thiết bị đeo tay</div>
            <div className="mt-1 font-medium text-slate-100">
              {deviceInfo ? deviceInfo.name : 'Xiaomi Smart Band 10'}
            </div>
          </div>

          <div>
            <div className="text-slate-500">Pin & Tín hiệu RSSI</div>
            <div className="mt-1 font-mono tabular-nums text-slate-100">
              {deviceInfo ? `${deviceInfo.batteryPercent}% · ${deviceInfo.rssiDbm} dBm` : '—'}
            </div>
          </div>

          <div>
            <div className="text-slate-500">Trình duyệt Web Bluetooth</div>
            <div className="mt-1 font-medium text-slate-200">
              {isWebBluetoothAvailable
                ? 'Hỗ trợ (Chrome / Android)'
                : 'Chạy chế độ mô phỏng (Cần Chrome trên Oppo)'}
            </div>
          </div>
        </div>

        {bleError && (
          <div className="mt-4 px-3.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-400/25 text-xs text-amber-200">
            {bleError}
          </div>
        )}
      </section>

      {/* Section 2: Google Maps Notification Bridge (G-Navigation Free Engine) */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-[#11151C] border border-white/[0.08] rounded-2xl p-6 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold text-white flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-sky-400" />
                Bắt thông báo từ Google Maps (Oppo Find X8)
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                Khi bạn mở Google Maps trên Oppo Find X8, hệ thống tự phân tích thông báo chỉ
                đường tiếng Việt/Anh và đẩy thẳng lên màn hình OLED Mi Band 10.
              </p>
            </div>
            {isNotificationOverrideActive && (
              <button
                type="button"
                onClick={onClearNotificationOverride}
                className="px-2.5 py-1.5 text-xs font-medium text-amber-200 bg-amber-500/15 border border-amber-400/30 rounded-lg hover:bg-amber-500/25 whitespace-nowrap shrink-0"
              >
                Quay lại lộ trình
              </button>
            )}
          </div>

          <form onSubmit={handleSubmitNotification} className="space-y-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Tiêu đề thông báo Google Maps (khoảng cách & hướng rẽ)
              </label>
              <input
                type="text"
                value={notifTitle}
                onChange={(e) => setNotifTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#161B24] border border-white/10 focus:border-sky-400/60 focus:outline-none rounded-xl text-white"
                placeholder="VD: 150 m · Rẽ phải"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Nội dung phụ (tên đường & giờ dự kiến đến)
              </label>
              <input
                type="text"
                value={notifSubtext}
                onChange={(e) => setNotifSubtext(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#161B24] border border-white/10 focus:border-sky-400/60 focus:outline-none rounded-xl text-white"
                placeholder="VD: vào Đường Lê Lợi · Đến 14:25"
              />
            </div>

            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 transition-colors"
            >
              <Send className="w-3.5 h-3.5" />
              Đẩy thông báo lên Mi Band 10 ngay
            </button>
          </form>

          {/* Quick Test Presets */}
          <div className="pt-2 border-t border-white/[0.06]">
            <div className="text-xs text-slate-400 mb-2">
              Mẫu thông báo Google Maps thực tế (chạm để thử):
            </div>
            <div className="space-y-1.5">
              {SAMPLE_GMAPS_NOTIFICATIONS.map((sample, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    setNotifTitle(sample.title);
                    setNotifSubtext(sample.subtext);
                    onPushGoogleMapsNotification(sample.title, sample.subtext);
                  }}
                  className="w-full text-left px-3 py-2 rounded-xl bg-[#161B24] hover:bg-[#1E2532] border border-white/[0.06] transition-colors flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-100 truncate">
                      {sample.title}
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">{sample.subtext}</div>
                  </div>
                  <BellRing className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Sync & Haptic Settings (All Pro G-Navigation Features Unlocked Free) */}
        <div className="bg-[#11151C] border border-white/[0.08] rounded-2xl p-6 space-y-5">
          <div>
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <Vibrate className="w-4 h-4 text-emerald-400" />
              Cấu hình đồng bộ & Rung cảnh báo (Bản miễn phí mở full)
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Tối ưu chu kỳ gửi gói tin BLE giúp pin Mi Band 10 và Oppo Find X8 duy trì lâu nhất
              khi đi xe ngoài trời.
            </p>
          </div>

          {/* Sync Frequency */}
          <div>
            <div className="text-xs text-slate-300 mb-2">Tần suất cập nhật bản đồ OLED</div>
            <div className="grid grid-cols-3 gap-1.5 p-1 bg-[#161B24] border border-white/[0.07] rounded-xl">
              {([1000, 2000, 3000] as Array<1000 | 2000 | 3000>).map((ms) => (
                <button
                  key={ms}
                  type="button"
                  onClick={() => onUpdateBleSettings({ syncIntervalMs: ms })}
                  className={`py-2 px-2 text-xs font-mono tabular-nums rounded-lg transition-colors ${
                    bleSettings.syncIntervalMs === ms
                      ? 'bg-sky-500/20 text-sky-300 border border-sky-400/30'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  {ms / 1000}s / khung
                </button>
              ))}
            </div>
          </div>

          {/* OLED Brightness Slider */}
          <div>
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-slate-300">Độ sáng hiển thị OLED ngoài trời</span>
              <span className="font-mono tabular-nums text-sky-300">
                {oledConfig.brightnessPercent}%
              </span>
            </div>
            <input
              type="range"
              min={50}
              max={100}
              step={5}
              value={oledConfig.brightnessPercent}
              onChange={(e) =>
                onUpdateOledConfig({ brightnessPercent: Number(e.target.value) })
              }
              className="w-full h-1.5 accent-sky-400 bg-slate-800 rounded-lg cursor-pointer"
            />
          </div>

          {/* Toggle Options */}
          <div className="space-y-2.5 pt-2 border-t border-white/[0.06]">
            {[
              {
                label: 'Gửi dữ liệu đường vector cho bản đồ thu nhỏ',
                desc: 'Nén tối đa 10 điểm toạ độ (~20 byte) vẽ mượt đường cong trên Mi Band 10',
                checked: bleSettings.sendMiniMapVector,
                onToggle: () =>
                  onUpdateBleSettings({
                    sendMiniMapVector: !bleSettings.sendMiniMapVector,
                  }),
              },
              {
                label: 'Khử dấu tiếng Việt tự động khi gửi qua BLE',
                desc: 'Tránh lỗi ô vuông font chữ trên bản nội địa / quốc tế firmware cũ',
                checked: oledConfig.stripVietnamese,
                onToggle: () =>
                  onUpdateOledConfig({ stripVietnamese: !oledConfig.stripVietnamese }),
              },
              {
                label: 'Rung nhẹ cảnh báo trước ngã rẽ 200 m',
                desc: '1 nhịp rung ngắn để bạn chuẩn bị chuyển làn sớm',
                checked: bleSettings.hapticAlert200m,
                onToggle: () =>
                  onUpdateBleSettings({ hapticAlert200m: !bleSettings.hapticAlert200m }),
              },
              {
                label: 'Rung kép cảnh báo sát ngã rẽ 50 m',
                desc: '2 nhịp rung rõ giúp nhận biết ngay mà không cần nhìn điện thoại',
                checked: bleSettings.hapticAlert50m,
                onToggle: () =>
                  onUpdateBleSettings({ hapticAlert50m: !bleSettings.hapticAlert50m }),
              },
            ].map((item, idx) => (
              <button
                key={idx}
                type="button"
                onClick={item.onToggle}
                className="w-full text-left px-3.5 py-2.5 rounded-xl bg-[#161B24] hover:bg-[#1B212D] border border-white/[0.06] flex items-center justify-between gap-3 transition-colors"
              >
                <div>
                  <div className="text-xs font-medium text-slate-100">{item.label}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{item.desc}</div>
                </div>
                <div
                  className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 border transition-colors ${
                    item.checked
                      ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                      : 'bg-[#0F1218] border-white/15 text-transparent'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" strokeWidth={3} />
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Section 3: Live BLE GATT Binary Packet Stream */}
      <section className="bg-[#11151C] border border-white/[0.08] rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-base font-semibold text-white">
              Gói tin BLE thời gian thực gửi sang Mi Band 10
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Mỗi khung dữ liệu nhỏ gọn dưới 64 byte (tương thích hoàn toàn BLE 5.4 MTU thấp).
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-400">
            {packetHistory.length} gói gần nhất
          </span>
        </div>

        {packetHistory.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-white/10 rounded-xl">
            Chưa có gói tin nào. Hãy bấm &quot;Mô phỏng chạy xe&quot; hoặc gửi một thông báo Google
            Maps ở trên để quan sát gói BLE.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/[0.08] text-slate-400">
                  <th className="py-2.5 pr-4 font-medium">Thời gian</th>
                  <th className="py-2.5 pr-4 font-medium">Nguồn</th>
                  <th className="py-2.5 pr-4 font-medium">Tên đường trên Band</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Còn lại</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Điểm map</th>
                  <th className="py-2.5 pr-4 font-medium text-right">Kích thước</th>
                  <th className="py-2.5 font-medium">Khung Hex (BLE GATT)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05] font-mono tabular-nums">
                {packetHistory.slice(0, 8).map((pkt) => (
                  <tr key={pkt.id} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 pr-4 text-slate-400 whitespace-nowrap">
                      {pkt.timestamp}
                    </td>
                    <td className="py-2.5 pr-4 font-sans text-slate-300 whitespace-nowrap">
                      {pkt.source === 'gmaps-notification' ? 'Thông báo G-Maps' : 'Lộ trình trực tiếp'}
                    </td>
                    <td className="py-2.5 pr-4 font-sans text-white max-w-[180px] truncate">
                      {pkt.streetText}
                    </td>
                    <td className="py-2.5 pr-4 text-right text-sky-300 whitespace-nowrap">
                      {formatDistanceVi(pkt.distanceMeters)}
                    </td>
                    <td className="py-2.5 pr-4 text-right text-slate-300">
                      {pkt.vectorPointCount} pts
                    </td>
                    <td className="py-2.5 pr-4 text-right text-emerald-300 whitespace-nowrap">
                      {pkt.byteLength} B
                    </td>
                    <td className="py-2.5 text-[11px] text-slate-400 whitespace-nowrap">
                      {pkt.hexPreview}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
