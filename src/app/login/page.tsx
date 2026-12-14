"use client";

import { FormEvent, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  Phone,
  ShieldCheck,
  Tv,
  Wifi,
} from "lucide-react";
import { ApiRequestError } from "@/client/api";
import { useAuth } from "@/client/auth-context";

export default function LoginPage() {
  const { user, loading: authLoading, login } = useAuth();
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!authLoading && user) {
      router.replace("/dashboard");
    }
  }, [authLoading, user, router]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submittingRef.current) return;
    setError(null);

    if (!email.trim() || !password) {
      setError("Vui lòng nhập đầy đủ email và mật khẩu.");
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      router.replace("/dashboard");
    } catch (err) {
      if (err instanceof ApiRequestError) {
        setError(err.message);
      } else {
        setError("Không thể kết nối đến máy chủ. Vui lòng thử lại.");
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div className="grid min-h-screen bg-white lg:grid-cols-12">
      {/* Left Brand Showcase with VNPT background */}
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-[#004c99] via-[#0066cc] to-[#003377] lg:col-span-7 lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
        {/* Subtle VNPT image background layer */}
        <div
          className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-18 mix-blend-luminosity scale-105"
          style={{ backgroundImage: "url('/images/logo-VNPT.jpg')" }}
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#00285e]/90 via-[#004c99]/55 to-[#005bb5]/65" />
        {/* Soft decorative glow */}
        <div className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-sky-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-blue-300/15 blur-3xl" />

        {/* Top badge */}
        <div className="relative z-10 flex items-center justify-between">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-xs font-semibold tracking-wide text-blue-50 backdrop-blur-sm">
            <ShieldCheck className="h-4 w-4 text-sky-300" />
            <span>VNPT Kiến An – Hải Phòng</span>
          </div>
        </div>

        {/* Center hero with crisp VNPT logo card */}
        <div className="relative z-10 my-auto max-w-xl py-10">
          <div className="inline-flex overflow-hidden rounded-2xl bg-white p-2.5 shadow-xl shadow-blue-950/30 ring-1 ring-white/40">
            <img
              src="/images/logo-VNPT.jpg"
              alt="Logo VNPT"
              className="h-14 w-auto rounded-xl object-contain"
            />
          </div>

          <h1 className="mt-7 text-4xl font-bold tracking-tight text-white xl:text-5xl">
            VNPT HelpDesk
          </h1>
          <p className="mt-2 text-lg font-medium text-sky-200">
            Cổng quản lý & hỗ trợ kỹ thuật khách hàng
          </p>
          <p className="mt-4 text-sm leading-relaxed text-blue-100/90">
            Tiếp nhận yêu cầu tập trung, hỗ trợ điều phối kỹ thuật viên và theo
            dõi tiến độ xử lý sự cố dịch vụ viễn thông tại khu vực Kiến An – Hải
            Phòng.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <div className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-medium text-white backdrop-blur-xs">
              <Wifi className="h-4 w-4 text-sky-300" />
              <span>Internet FiberVNN</span>
            </div>
            <div className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-medium text-white backdrop-blur-xs">
              <Tv className="h-4 w-4 text-sky-300" />
              <span>Truyền hình MyTV</span>
            </div>
            <div className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-medium text-white backdrop-blur-xs">
              <Phone className="h-4 w-4 text-sky-300" />
              <span>Điện thoại cố định</span>
            </div>
          </div>
        </div>

        {/* Bottom subtle line */}
        <div className="relative z-10 text-xs text-blue-200/80">
          Bản mẫu thực tập chạy cục bộ với dữ liệu giả lập — Không phải hệ thống
          nội bộ chính thức của VNPT.
        </div>
      </div>

      {/* Right Login Form Panel */}
      <div className="flex flex-col justify-center bg-slate-50/70 px-6 py-12 sm:px-10 lg:col-span-5 lg:bg-white lg:px-12 xl:px-16">
        <div className="mx-auto w-full max-w-md">
          {/* Mobile header logo */}
          <div className="mb-8 flex items-center gap-3.5 lg:hidden">
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-xs">
              <img
                src="/images/logo-VNPT.jpg"
                alt="Logo VNPT"
                className="h-10 w-auto rounded-lg object-contain"
              />
            </div>
            <div>
              <div className="text-lg font-bold text-slate-900">
                VNPT HelpDesk
              </div>
              <div className="text-xs font-medium text-blue-600">
                VNPT Kiến An – Hải Phòng
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/80 bg-white p-7 shadow-sm lg:border-0 lg:p-0 lg:shadow-none">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-slate-900">
                Đăng nhập hệ thống
              </h2>
              <p className="mt-2 text-sm text-slate-500">
                Nhập email và mật khẩu được cấp để bắt đầu làm việc.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              className="mt-7 space-y-5"
              noValidate
            >
              <div>
                <label
                  htmlFor="email"
                  className="block text-sm font-semibold text-slate-700"
                >
                  Email đăng nhập
                </label>
                <div className="relative mt-2">
                  <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Nhập email đăng nhập..."
                    className="w-full rounded-xl border border-slate-300 bg-white py-3 pr-4 pl-10 text-sm text-slate-900 transition placeholder:text-slate-400 focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="block text-sm font-semibold text-slate-700"
                >
                  Mật khẩu
                </label>
                <div className="relative mt-2">
                  <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu..."
                    className="w-full rounded-xl border border-slate-300 bg-white py-3 pr-11 pl-10 text-sm text-slate-900 transition placeholder:text-slate-400 focus:border-blue-600 focus:ring-4 focus:ring-blue-600/10 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                    aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-md shadow-blue-600/20 transition hover:bg-blue-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-65"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>{submitting ? "Đang xác thực..." : "Đăng nhập"}</span>
              </button>
            </form>

            <p className="mt-5 text-center text-xs text-slate-400">
              Môi trường thử nghiệm cục bộ — chỉ sử dụng tài khoản mẫu đã cấp.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
