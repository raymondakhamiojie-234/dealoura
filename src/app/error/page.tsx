import Link from 'next/link'
import { AlertTriangle, ArrowLeft } from 'lucide-react'

export default async function AuthErrorPage(props: {
  searchParams: Promise<{ message?: string }>
}) {
  const searchParams = await props.searchParams
  const message =
    searchParams.message || 'Authentication could not be completed. Please try again.'

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#ebf1f5] p-4 font-sans text-[#010b13]">
      <div className="w-full max-w-md space-y-6 rounded-3xl bg-white p-8 sm:p-10 shadow-xl border border-[#d2dde4] text-center">
        <div className="w-12 h-12 rounded-2xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center mx-auto">
          <AlertTriangle className="w-6 h-6" />
        </div>

        <div className="space-y-2">
          <h1 className="text-xl font-black tracking-tight text-[#010b13]">
            Authentication Error
          </h1>
          <p className="text-xs text-[#526371] leading-relaxed bg-[#ebf1f5] p-3.5 rounded-xl border border-[#d2dde4] break-words">
            {message}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
          <Link
            href="/login"
            className="flex-1 py-3 px-4 rounded-xl bg-[#010b13] hover:bg-[#18263B] text-[#ebf1f5] font-bold text-xs transition flex items-center justify-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Sign In</span>
          </Link>
          <Link
            href="/"
            className="py-3 px-4 rounded-xl bg-[#ebf1f5] hover:bg-[#d2dde4] text-[#010b13] border border-[#d2dde4] font-bold text-xs transition"
          >
            Home
          </Link>
        </div>
      </div>
    </div>
  )
}
