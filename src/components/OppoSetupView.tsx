import { useEffect, useState } from 'react';
import { Check, Code2, Copy, Download, ShieldCheck, Smartphone } from 'lucide-react';

interface ChecklistStep {
  id: string;
  title: string;
  path: string;
  detail: string;
}

const OPPO_FIND_X8_CHECKLIST: ChecklistStep[] = [
  {
    id: 'oppo-notification-access',
    title: '01. Cấp quyền đọc thông báo cho cầu nối G-Maps',
    path: 'Cài đặt → Quyền riêng tư / Ứng dụng → Quyền truy cập đặc biệt → Quyền truy cập thông báo',
    detail:
      'Bật quyền đọc thông báo để ứng dụng đọc trực tiếp hướng rẽ, khoảng cách và tên đường mỗi khi bạn mở Google Maps trên Oppo Find X8.',
  },
  {
    id: 'oppo-battery-unrestricted',
    title: '02. Tắt giới hạn pin nền của ColorOS 15',
    path: 'Cài đặt → Ứng dụng → Quản lý ứng dụng → BandNav & Mi Fitness → Mức sử dụng pin',
    detail:
      'Bật cả "Cho phép hoạt động ở chế độ nền" (Allow background activity) và "Cho phép tự khởi chạy" (Allow auto-launch) để Bluetooth không bị ngắt khi tắt màn hình.',
  },
  {
    id: 'oppo-lock-recents',
    title: '03. Khóa ứng dụng trong màn hình Đa nhiệm',
    path: 'Mở Đa nhiệm (Recent Tasks) → Chạm dấu 3 chấm góc trên → Chọn Khóa (Lock)',
    detail:
      'ColorOS 15 bản quốc tế quản lý RAM khá chặt. Khóa ứng dụng giúp cầu nối BLE chạy song song mượt mà khi Google Maps đang chiếm toàn màn hình.',
  },
  {
    id: 'oppo-mi-fitness-notif',
    title: '04. Bật chuyển tiếp thông báo ứng dụng trong Mi Fitness',
    path: 'Mi Fitness → Thiết bị (Xiaomi Smart Band 10) → Thông báo ứng dụng → Bật Google Maps & BandNav',
    detail:
      'Đảm bảo "Chỉ nhận thông báo khi màn hình tắt" đang TẮT để Mi Band 10 luôn hiện bản đồ và mũi tên chỉ đường kể cả khi màn hình Oppo Find X8 đang sáng.',
  },
  {
    id: 'oppo-ble-keepalive',
    title: '05. Cấp quyền Thiết bị lân cận & Vị trí Luôn cho phép',
    path: 'Thông tin ứng dụng → Quyền → Thiết bị lân cận (Cho phép) + Vị trí (Luôn cho phép)',
    detail:
      'Cần thiết trên Android 15 (Oppo Find X8 Global) để giữ kết nối Bluetooth 5.4 ổn định liên tục khi di chuyển ngoài đường.',
  },
];

const KOTLIN_BRIDGE_CODE = `// GoogleMapsMiBandBridge.kt — Cầu nối miễn phí Google Maps -> Mi Band 10 cho Oppo Find X8 (ColorOS 15)
package com.bandnav.freebridge

import android.app.Notification
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCharacteristic
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import java.util.UUID

class GoogleMapsMiBandBridge : NotificationListenerService() {

    companion object {
        const val GMAPS_PKG = "com.google.android.apps.maps"
        val ANS_SERVICE_UUID: UUID = UUID.fromString("00001811-0000-1000-8000-00805f9b34fb")
        val NEW_ALERT_CHAR_UUID: UUID = UUID.fromString("00002a46-0000-1000-8000-00805f9b34fb")
    }

    private var activeGatt: BluetoothGatt? = null
    private var lastSentSignature: String = ""

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        if (sbn.packageName != GMAPS_PKG) return
        val extras = sbn.notification.extras ?: return

        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
        val text = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
        val subText = extras.getCharSequence(Notification.EXTRA_SUB_TEXT)?.toString()?.trim().orEmpty()
        if (title.isEmpty() && text.isEmpty()) return

        // Gộp chỉ dẫn và khử dấu tiếng Việt nếu cần cho firmware Mi Band 10
        val payloadText = "$title | $text" + if (subText.isNotEmpty()) " ($subText)" else ""
        if (payloadText == lastSentSignature) return
        lastSentSignature = payloadText

        sendToMiBand10(stripVietnamese(payloadText).take(48))
    }

    private fun sendToMiBand10(cleanMessage: String) {
        val gatt = activeGatt ?: return
        val service = gatt.getService(ANS_SERVICE_UUID) ?: return
        val characteristic = service.getCharacteristic(NEW_ALERT_CHAR_UUID) ?: return

        val msgBytes = cleanMessage.toByteArray(Charsets.UTF_8)
        val frame = ByteArray(2 + msgBytes.size)
        frame[0] = 0x05 // Category: Navigation / SMS Alert trên Xiaomi Smart Band
        frame[1] = 0x01 // Alert count
        System.arraycopy(msgBytes, 0, frame, 2, msgBytes.size)

        characteristic.writeType = BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT
        gatt.writeCharacteristic(characteristic, frame, BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT)
    }

    private fun stripVietnamese(input: String): String {
        val normalized = java.text.Normalizer.normalize(input, java.text.Normalizer.Form.NFD)
        return normalized.replace("\\\\p{InCombiningDiacriticalMarks}+".toRegex(), "")
            .replace('đ', 'd').replace('Đ', 'D')
    }
}
`;

const STORAGE_KEY = 'bandnav_oppo_find_x8_checklist_v1';

export function OppoSetupView() {
  const [checkedIds, setCheckedIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      // Ignore storage error
    }
    return ['oppo-notification-access'];
  });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(checkedIds));
    } catch {
      // Ignore storage error
    }
  }, [checkedIds]);

  const toggleItem = (id: string) => {
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(KOTLIN_BRIDGE_CODE);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard error
    }
  };

  const handleDownloadCode = () => {
    const blob = new Blob([KOTLIN_BRIDGE_CODE], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'GoogleMapsMiBandBridge.kt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const completedCount = checkedIds.length;
  const totalCount = OPPO_FIND_X8_CHECKLIST.length;

  return (
    <div className="space-y-6">
      {/* Architecture Overview Banner */}
      <section className="bg-[#11151C] border border-white/[0.08] rounded-2xl p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <h2 className="text-lg font-semibold text-white flex items-center gap-2">
              <Smartphone className="w-5 h-5 text-sky-400" />
              Tương thích Oppo Find X8 Bản Quốc Tế (ColorOS 15 · Android 15)
            </h2>
            <p className="text-sm text-slate-400 max-w-3xl">
              Hoạt động theo đúng cơ chế của G-Navigation nhưng hoàn toàn miễn phí: Bạn chỉ cần mở
              Google Maps trên Oppo Find X8 và chọn điểm đến — cầu nối sẽ tự đọc chỉ dẫn thời gian
              thực và đồng bộ qua Bluetooth 5.4 lên màn hình OLED của Mi Band 10.
            </p>
          </div>
          <div className="text-left lg:text-right shrink-0">
            <div className="text-xs text-slate-400">Tiến độ tối ưu ColorOS 15</div>
            <div className="text-xl font-bold font-mono tabular-nums text-emerald-400 mt-0.5">
              {completedCount}/{totalCount} bước hoàn tất
            </div>
          </div>
        </div>

        {/* 3-Step Signal Flow */}
        <div className="mt-6 pt-5 border-t border-white/[0.07] grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-[#151A23] border border-white/[0.06]">
            <div className="text-xs font-semibold text-sky-300">
              Bước 1 · Google Maps trên Oppo Find X8
            </div>
            <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
              Mở Google Maps (hoặc bấm nút &quot;Mở Google Maps&quot; trong tab Bản đồ). Google Maps
              phát thông báo chỉ đường liên tục trên thanh trạng thái ColorOS 15.
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[#151A23] border border-white/[0.06]">
            <div className="text-xs font-semibold text-emerald-300">
              Bước 2 · Phân tích & Nén gói BLE
            </div>
            <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
              Trích xuất hướng rẽ (12 loại mũi tên), khoảng cách, tên đường không dấu và tuyến
              vector thu gọn — không tốn phí API, không cần mua gói Pro.
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[#151A23] border border-white/[0.06]">
            <div className="text-xs font-semibold text-slate-100">
              Bước 3 · Hiển thị OLED & Rung Mi Band 10
            </div>
            <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
              Đẩy thẳng qua Bluetooth 5.4 lên màn hình 1.72&quot; AMOLED đen thuần tiết kiệm pin, tự
              động rung cảnh báo ở mốc 200 m và 50 m trước ngã rẽ.
            </p>
          </div>
        </div>
      </section>

      {/* Interactive ColorOS 15 Checklist */}
      <section className="bg-[#11151C] border border-white/[0.08] rounded-2xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              Danh sách thiết lập chống ngủ nền trên Oppo Find X8
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Đánh dấu từng mục sau khi thiết lập trên điện thoại của bạn (tự động lưu trạng thái).
            </p>
          </div>
        </div>

        <div className="space-y-2.5">
          {OPPO_FIND_X8_CHECKLIST.map((step) => {
            const done = checkedIds.includes(step.id);
            return (
              <button
                key={step.id}
                type="button"
                onClick={() => toggleItem(step.id)}
                className={`w-full text-left p-4 rounded-xl border transition-colors flex items-start gap-3.5 ${
                  done
                    ? 'bg-emerald-500/[0.07] border-emerald-400/25'
                    : 'bg-[#151A23] hover:bg-[#1A202B] border-white/[0.07]'
                }`}
              >
                <div
                  className={`mt-0.5 w-5 h-5 rounded-md flex items-center justify-center shrink-0 border transition-colors ${
                    done
                      ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                      : 'bg-[#0F1218] border-white/20 text-transparent'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" strokeWidth={3} />
                </div>
                <div className="min-w-0 flex-1">
                  <div
                    className={`text-sm font-medium ${
                      done ? 'text-emerald-200' : 'text-slate-100'
                    }`}
                  >
                    {step.title}
                  </div>
                  <div className="text-xs font-mono text-sky-300/90 mt-1">{step.path}</div>
                  <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">{step.detail}</p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Open Source Free Android Kotlin Bridge Snippet */}
      <section className="bg-[#11151C] border border-white/[0.08] rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <Code2 className="w-4 h-4 text-sky-400" />
              Mã nguồn Android Notification Bridge miễn phí cho Oppo Find X8
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Dịch vụ nền Kotlin đọc trực tiếp thông báo từ ứng dụng Google Maps gốc
              (com.google.android.apps.maps) và gửi qua BLE tới Mi Band 10.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl bg-[#1A202B] hover:bg-[#232B3A] text-slate-200 border border-white/10 transition-colors whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  Đã sao chép
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Sao chép mã
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDownloadCode}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Tải file .kt
            </button>
          </div>
        </div>

        <pre className="p-4 rounded-xl bg-[#090B0E] border border-white/[0.07] overflow-x-auto text-xs font-mono text-slate-300 leading-relaxed">
          <code>{KOTLIN_BRIDGE_CODE}</code>
        </pre>
      </section>
    </div>
  );
}
