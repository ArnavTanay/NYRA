"use client"

import { supabase } from "@/lib/supabaseClient"
import { useEffect, useRef, useState } from "react"
import "./login.css"

export default function LoginPage() {
  const [isLogin, setIsLogin] = useState(true)
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [fullName, setFullName] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)

  const [msg, setMsg] = useState("")
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    try { document.documentElement.dataset.theme = JSON.parse(localStorage.getItem('nyra-theme') || '"light"') } catch {}
    const c = canvas.current!
    const g = c.getContext('2d')!
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const mouse = { x: -999, y: -999 }
    let w = 0, h = 0, frame = 0
    const dots = Array.from({ length: 16 }, (_, i) => ({
      x: Math.random(), y: Math.random(), r: 3 + (i % 4) * 2,
      vx: (Math.random() - 0.5) * 0.5, vy: (Math.random() - 0.5) * 0.5, px: 0, py: 0,
    }))
    const size = () => {
      const k = devicePixelRatio || 1
      w = innerWidth; h = innerHeight
      c.width = w * k; c.height = h * k
      g.setTransform(k, 0, 0, k, 0, 0)
      dots.forEach(d => { d.px = d.x * w; d.py = d.y * h })
      if (still) draw()
    }
    const draw = () => {
      g.clearRect(0, 0, w, h)
      const ink = getComputedStyle(c).color
      g.fillStyle = ink; g.strokeStyle = ink
      dots.forEach(d => {
        if (!still) {
          const dx = d.px - mouse.x, dy = d.py - mouse.y, far = Math.hypot(dx, dy) || 1
          const push = far < 110 ? (110 - far) / 30 : 0
          d.px = (d.px + d.vx + (dx / far) * push + w) % w
          d.py = (d.py + d.vy + (dy / far) * push + h) % h
        }
        const near = Math.hypot(d.px - mouse.x, d.py - mouse.y)
        if (near < 190) {
          g.globalAlpha = (1 - near / 190) * 0.5
          g.beginPath(); g.moveTo(mouse.x, mouse.y); g.lineTo(d.px, d.py); g.stroke()
        }
        g.globalAlpha = 0.75
        g.beginPath(); g.arc(d.px, d.py, d.r, 0, Math.PI * 2); g.fill()
      })
      if (!still) frame = requestAnimationFrame(draw)
    }
    const move = (e: PointerEvent) => { mouse.x = e.clientX; mouse.y = e.clientY }
    const leave = () => { mouse.x = mouse.y = -999 }
    size()
    if (!still) draw()
    addEventListener('resize', size)
    addEventListener('pointermove', move)
    addEventListener('pointerdown', move)
    addEventListener('pointerup', leave)
    document.documentElement.addEventListener('pointerleave', leave)
    return () => {
      cancelAnimationFrame(frame)
      removeEventListener('resize', size)
      removeEventListener('pointermove', move)
      removeEventListener('pointerdown', move)
      removeEventListener('pointerup', leave)
      document.documentElement.removeEventListener('pointerleave', leave)
    }
  }, [])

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
      setMsg("Please enter your email and password.")
      return
    }
    setMsg("")
    setLoading(true)
    try {
      if (isLogin) {
        const { ok, error } = await loginViaServer()
        if (!ok) setMsg(error || 'Login failed')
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
          setMsg(error.message)
        } else if (data.user && data.user.identities && data.user.identities.length === 0) {
          // email already registered
          setMsg("An account with this email already exists. Please log in.")
          setIsLogin(true)
        } else if (data.session) {
          // confirmation is off: reuse the login path so the server sets the session cookie
          const { ok } = await loginViaServer()
          if (ok) window.location.href = '/'
          else {
            setMsg("Account created! Please log in.")
            setIsLogin(true)
          }
        } else {
          setMsg("Check your email to confirm your account!")
        }
      }
    } catch (e) {
      setMsg("Something went wrong. Please try again.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="lg">
      <canvas ref={canvas} aria-hidden />
      <form onSubmit={e => { e.preventDefault(); handleAuth() }}>
        <h1>NYRA</h1>
        <p>{isLogin ? "Welcome back. Your thoughts are where you left them." : "Make room for your thoughts."}</p>
        {!isLogin && <input value={fullName} onChange={e => setFullName(e.target.value)} placeholder="Your name" aria-label="Your name" autoComplete="name" />}
        <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="Email" aria-label="Email" autoComplete="email" />
        <input type={showPassword ? "text" : "password"} value={password} onChange={e => setPassword(e.target.value)} placeholder="Password" aria-label="Password" autoComplete={isLogin ? "current-password" : "new-password"} />
        <button type="button" className="link" onClick={() => setShowPassword(!showPassword)}>{showPassword ? "Hide password" : "Show password"}</button>
        {msg && <p className="msg" role="alert">{msg}</p>}
        <button className="go" disabled={loading}>{loading ? "One moment…" : isLogin ? "Log in" : "Create account"}</button>
        <p>
          {isLogin ? "New here? " : "Have an account? "}
          <button type="button" className="link" disabled={loading} onClick={() => { setIsLogin(!isLogin); setMsg("") }}>{isLogin ? "Sign up" : "Log in"}</button>
        </p>
      </form>
    </main>
  )
}
