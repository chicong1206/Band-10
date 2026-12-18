import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  FileCode2,
  FolderArchive,
  GitBranch,
  Loader2,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import {
  buildAndroidProjectFiles,
  downloadAndroidApkProjectZip,
} from '../utils/androidProjectZip';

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

  // APK Android Project Builder Configuration
  const [appName, setAppName] = useState('BandNav Mi Band 10');
  const [packageName, setPackageName] = useState('com.bandnav.freebridge');
  const [webAppUrl, setWebAppUrl] = useState(() =>
    typeof window !== 'undefined' ? window.location.origin : ''
  );
  const [stripVietnameseByDefault, setStripVietnameseByDefault] = useState(true);
  const [selectedFilePath, setSelectedFilePath] = useState<string>(
    '.github/workflows/build-apk.yml'
  );
  const [isExportingZip, setIsExportingZip] = useState(false);
  const [exportSuccessName, setExportSuccessName] = useState<string | null>(null);
  const [copiedFile, setCopiedFile] = useState(false);

  const projectFiles = useMemo(
    () =>
      buildAndroidProjectFiles({
        appName,
        packageName,
        webAppUrl,
        stripVietnameseByDefault,
      }),
    [appName, packageName, webAppUrl, stripVietnameseByDefault]
  );

  const activeFile =
    projectFiles.find((f) => f.path === selectedFilePath) ?? projectFiles[0];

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

  const handleDownloadApkZip = async () => {
    setIsExportingZip(true);
    setExportSuccessName(null);
    try {
      const fileName = await downloadAndroidApkProjectZip({
        appName,
        packageName,
        webAppUrl,
        stripVietnameseByDefault,
      });
      setExportSuccessName(fileName);
    } finally {
      setIsExportingZip(false);
    }
  };

  const handleCopyActiveFile = async () => {
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopiedFile(true);
      window.setTimeout(() => setCopiedFile(false), 1800);
    } catch {
      // Ignore clipboard error
    }
  };

  const completedCount = checkedIds.length;
  const totalCount = OPPO_FIND_X8_CHECKLIST.length;

  return (
    <div className="space-y-6">
      {/* Section 1: Android APK Project Builder & Exporter */}
      <section className="bg-[#11151C] border border-white/[0.08] rounded-2xl p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <h2 className="text-lg font-semibold text-white flex items-center gap-2">
              <FolderArchive className="w-5 h-5 text-sky-400" />
              Xuất gói dự án Android 15 để tạo file APK cho Oppo Find X8
            </h2>
            <p className="text-sm text-slate-400 max-w-3xl">
              Môi trường trình duyệt web không có sẵn trình biên dịch Android SDK để xuất trực tiếp
              file nhị phân <span className="font-mono text-slate-200">.apk</span>, vì vậy công cụ
              này đóng gói trọn bộ dự án Kotlin + Gradle 8.7 kèm sẵn{' '}
              <span className="text-sky-300 font-medium">GitHub Actions tạo file .apk tự động</span>{' '}
              (không cần cài Android Studio).
            </p>
          </div>

          <button
            type="button"
            onClick={handleDownloadApkZip}
            disabled={isExportingZip}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 text-xs font-semibold rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-slate-950 transition-colors whitespace-nowrap shrink-0"
          >
            {isExportingZip ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Đang đóng gói dự án...
              </>
            ) : (
              <>
                <Download className="w-4 h-4" />
                Tải gói tạo file APK (.zip)
              </>
            )}
          </button>
        </div>

        {exportSuccessName && (
          <div className="px-4 py-3 rounded-xl bg-emerald-500/12 border border-emerald-400/30 text-xs text-emerald-200 flex items-center justify-between gap-3">
            <span>
              Đã tải xong <strong className="font-mono">{exportSuccessName}</strong> ({projectFiles.length}{' '}
              tệp mã nguồn Android 15). Làm theo 1 trong 2 cách bên dưới để lấy file{' '}
              <span className="font-mono">app-debug.apk</span>.
            </span>
          </div>
        )}

        {/* Custom APK Configuration Form */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-2 border-t border-white/[0.07]">
          <div>
            <label className="block text-xs text-slate-400 mb-1">
              Tên ứng dụng hiển thị trên Oppo Find X8
            </label>
            <input
              type="text"
              value={appName}
              onChange={(e) => setAppName(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#161B24] border border-white/10 focus:border-sky-400/60 focus:outline-none rounded-xl text-white"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">
              Mã gói Android (Application ID)
            </label>
            <input
              type="text"
              value={packageName}
              onChange={(e) => setPackageName(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono bg-[#161B24] border border-white/10 focus:border-sky-400/60 focus:outline-none rounded-xl text-white"
            />
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1">
              URL bản đồ WebView tích hợp trong APK
            </label>
            <input
              type="text"
              value={webAppUrl}
              onChange={(e) => setWebAppUrl(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono bg-[#161B24] border border-white/10 focus:border-sky-400/60 focus:outline-none rounded-xl text-white"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setStripVietnameseByDefault((v) => !v)}
            className="inline-flex items-center gap-2.5 text-xs text-slate-300 hover:text-white transition-colors"
          >
            <span
              className={`w-4 h-4 rounded flex items-center justify-center border ${
                stripVietnameseByDefault
                  ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                  : 'bg-[#0F1218] border-white/20 text-transparent'
              }`}
            >
              <Check className="w-3 h-3" strokeWidth={3} />
            </span>
            Mặc định khử dấu tiếng Việt khi gửi thông báo Google Maps qua BLE tới Mi Band 10
          </button>

          <span className="text-xs text-slate-500 font-mono tabular-nums">
            Android 15 (SDK 35) · Min SDK 26 · Kotlin 2.0 · {projectFiles.length} tệp
          </span>
        </div>

        {/* 2 Ways to Build the Real APK */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-white/[0.07]">
          <div className="p-4 rounded-xl bg-[#151A23] border border-white/[0.06] space-y-1.5">
            <div className="text-xs font-semibold text-sky-300 flex items-center gap-1.5">
              <GitBranch className="w-3.5 h-3.5" />
              Cách 1 · Build APK tự động trên GitHub (Không cần PC)
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Giải nén file ZIP và đẩy lên 1 repo GitHub miễn phí → mở tab{' '}
              <strong className="text-slate-200">Actions</strong> → workflow{' '}
              <span className="font-mono text-slate-200">Build BandNav Mi Band 10 APK</span> tự biên
              dịch trong ~2 phút và xuất thẳng file{' '}
              <span className="font-mono text-emerald-300">app-debug.apk</span> tải về cài ngay trên
              Oppo Find X8.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#151A23] border border-white/[0.06] space-y-1.5">
            <div className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
              <Code2 className="w-3.5 h-3.5" />
              Cách 2 · Biên dịch bằng Android Studio trên máy tính
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Mở thư mục giải nén bằng Android Studio → chọn{' '}
              <strong className="text-slate-200">Build → Build APK(s)</strong> (hoặc chạy{' '}
              <span className="font-mono text-slate-200">gradle assembleDebug</span>) để lấy file{' '}
              <span className="font-mono text-emerald-300">app-debug.apk</span> và chép sang Oppo
              Find X8.
            </p>
          </div>
        </div>
      </section>

      {/* Section 2: Interactive Android Project File Inspector */}
      <section className="bg-[#11151C] border border-white/[0.08] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <FileCode2 className="w-4 h-4 text-sky-400" />
              Xem trước mã nguồn gói Android APK ({projectFiles.length} tệp)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">{activeFile.description}</p>
          </div>
          <button
            type="button"
            onClick={handleCopyActiveFile}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#1A202B] hover:bg-[#232B3A] text-slate-200 border border-white/10 transition-colors whitespace-nowrap"
          >
            {copiedFile ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                Đã sao chép
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Sao chép tệp này
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[270px_1fr]">
          {/* File Tree Sidebar */}
          <div className="border-b lg:border-b-0 lg:border-r border-white/[0.07] bg-[#0D1016] p-2.5 space-y-1 max-h-[420px] overflow-y-auto">
            {projectFiles.map((file) => {
              const active = file.path === activeFile.path;
              const shortLabel = file.path.split('/').pop() ?? file.path;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedFilePath(file.path)}
                  className={`w-full text-left px-3 py-2 rounded-lg transition-colors ${
                    active
                      ? 'bg-sky-500/15 text-sky-300 border border-sky-400/30'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.04] border border-transparent'
                  }`}
                >
                  <div className="text-xs font-mono font-medium truncate">{shortLabel}</div>
                  <div className="text-[10px] font-mono text-slate-500 truncate mt-0.5">
                    {file.path}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Code Viewer */}
          <pre className="p-4 bg-[#090B0E] overflow-auto max-h-[420px] text-xs font-mono text-slate-300 leading-relaxed">
            <code>{activeFile.content}</code>
          </pre>
        </div>
      </section>

      {/* Section 3: Interactive ColorOS 15 Checklist */}
      <section className="bg-[#11151C] border border-white/[0.08] rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-400" />
              Thiết lập sau khi cài APK trên Oppo Find X8 (ColorOS 15 Global)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Thực hiện đủ 5 bước này để ColorOS 15 không tự tắt cầu nối Bluetooth khi mở Google
              Maps.
            </p>
          </div>
          <div className="text-xs font-mono tabular-nums text-emerald-400 flex items-center gap-1.5 shrink-0">
            <Smartphone className="w-3.5 h-3.5" />
            {completedCount}/{totalCount} bước hoàn tất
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
    </div>
  );
}
