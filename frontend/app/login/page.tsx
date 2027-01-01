"use client"

import { supabase } from "@/lib/supabaseClient"
import { useState } from "react"

export default function LoginPage() {
  const [isLogin, setIsLogin] = useState(true)
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [fullName, setFullName] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)

  const loginViaServer = async () => {
    const res = await fetch('/auth/callback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    })
    let result: any = {}
    try { result = await res.json() } catch {}
    return { ok: res.ok, error: result?.error as string | undefined }
  }

  const handleAuth = async () => {
    if (loading) return
    if (!email || !password) {
      alert("Please enter your email and password.")
      return
    }
    setLoading(true)
    try {
      if (isLogin) {
        const { ok, error } = await loginViaServer()
        if (!ok) alert(error || 'Login failed')
        else window.location.href = '/'
      } else {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: fullName }
          }
        })

        if (error) {
          alert(error.message)
        } else if (data.user && data.user.identities && data.user.identities.length === 0) {
          // email already registered
          alert("An account with this email already exists. Please log in.")
          setIsLogin(true)
        } else if (data.session) {
          // confirmation is off: reuse the login path so the server sets the session cookie
          const { ok } = await loginViaServer()
          if (ok) window.location.href = '/'
          else {
            alert("Account created! Please log in.")
            setIsLogin(true)
          }
        } else {
          alert("Check your email to confirm your account!")
        }
      }
    } catch (e) {
      alert("Something went wrong. Please try again.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      onKeyDown={(e) => { if (e.key === "Enter") handleAuth() }}
      style={{
        minHeight: "100vh",
        backgroundColor: "var(--bg)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        fontFamily: "var(--font-geist-sans), sans-serif",
        padding: "2rem"
      }}
    >

      {/* Logo + branding */}
      <div style={{ textAlign: "center", marginBottom: "2rem" }}>
        <div style={{
          width: "80px", height: "80px", borderRadius: "50%",
          border: "1px solid var(--line)", backgroundColor: "var(--bg)",
          display: "flex", alignItems: "center", justifyContent: "center",
          margin: "0 auto 1rem", fontSize: "2rem"
        }}>✦</div>
        <h1 style={{ color: "var(--accent)", fontSize: "2rem", fontWeight: "700", margin: "0 0 0.25rem" }}>NYRA</h1>
        <p style={{ color: "var(--muted)", fontSize: "0.85rem", margin: 0 }}>NYRA remembers so you don't have to. 🤍</p>
      </div>

      {/* Card */}
      <div style={{
        backgroundColor: "var(--card)",
        border: "1px solid var(--line)",
        borderRadius: "16px",
        padding: "2rem",
        width: "100%",
        maxWidth: "420px"
      }}>
        <h2 style={{ color: "var(--text)", fontSize: "1.4rem", fontWeight: "600", margin: "0 0 0.5rem", textAlign: "center" }}>
          {isLogin ? "Welcome back" : "Create account"}
        </h2>
        <p style={{ color: "var(--muted)", fontSize: "0.9rem", textAlign: "center", margin: "0 0 1.75rem" }}>
          {isLogin ? "Log in to continue your journey" : "Start your journey with NYRA"}
        </p>

        {/* Full name — signup only */}
        {!isLogin && (
          <div style={{ position: "relative", marginBottom: "1rem" }}>
            <span style={{ position: "absolute", left: "14px", top: "50%", transform: "translateY(-50%)", color: "var(--muted)", fontSize: "1rem" }}>👤</span>
            <input
              type="text"
              placeholder="Full name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              disabled={loading}
              style={{
                width: "100%", padding: "0.85rem 1rem 0.85rem 2.75rem",
                backgroundColor: "var(--bg)", border: "1px solid var(--line)",
                borderRadius: "10px", color: "var(--text)", fontSize: "0.95rem",
                outline: "none", boxSizing: "border-box"
              }}
            />
          </div>
        )}

        {/* Email */}
        <div style={{ position: "relative", marginBottom: "1rem" }}>
          <span style={{ position: "absolute", left: "14px", top: "50%", transform: "translateY(-50%)", color: "var(--muted)", fontSize: "1rem" }}>✉</span>
          <input
            type="email"
            placeholder="Email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={loading}
            style={{
              width: "100%", padding: "0.85rem 1rem 0.85rem 2.75rem",
              backgroundColor: "var(--bg)", border: "1px solid var(--line)",
              borderRadius: "10px", color: "var(--text)", fontSize: "0.95rem",
              outline: "none", boxSizing: "border-box"
            }}
          />
        </div>

        {/* Password */}
        <div style={{ position: "relative", marginBottom: "1.5rem" }}>
          <span style={{ position: "absolute", left: "14px", top: "50%", transform: "translateY(-50%)", color: "var(--muted)", fontSize: "1rem" }}>🔒</span>
          <input
            type={showPassword ? "text" : "password"}
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={loading}
            style={{
              width: "100%", padding: "0.85rem 3rem 0.85rem 2.75rem",
              backgroundColor: "var(--bg)", border: "1px solid var(--line)",
              borderRadius: "10px", color: "var(--text)", fontSize: "0.95rem",
              outline: "none", boxSizing: "border-box"
            }}
          />
          <button
            onClick={() => setShowPassword(!showPassword)}
            type="button"
            style={{
              position: "absolute", right: "14px", top: "50%", transform: "translateY(-50%)",
              background: "none", border: "none", color: "var(--muted)", cursor: "pointer", fontSize: "1rem"
            }}
          >{showPassword ? "🙈" : "👁"}</button>
        </div>

        {/* Submit */}
        <button
          type="button"
          onClick={handleAuth}
          disabled={loading}
          style={{
            width: "100%", padding: "0.9rem",
            backgroundColor: loading ? "var(--accent)" : "var(--accent)",
            border: "none",
            borderRadius: "10px", color: "var(--text)",
            fontSize: "1rem", fontWeight: "600",
            cursor: loading ? "not-allowed" : "pointer"
          }}
        >
          {loading ? "Loading..." : (isLogin ? "Log in" : "Sign up")}
        </button>

        {/* Toggle */}
        <p style={{ textAlign: "center", marginTop: "1.5rem", color: "var(--muted)", fontSize: "0.9rem" }}>
          {isLogin ? "Don't have an account? " : "Already have an account? "}
          <span
            onClick={() => !loading && setIsLogin(!isLogin)}
            style={{ color: "var(--accent)", cursor: loading ? "default" : "pointer", fontWeight: "500" }}
          >
            {isLogin ? "Sign up" : "Log in"}
          </span>
        </p>
      </div>
    </div>
  )
}