import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type InputHTMLAttributes,
  type ReactNode,
} from "react";
import { useAuth } from "../auth/AuthContext";

import logo from "../assets/Novvan_logo.png";

/* ───────────────────────── Fondo animado con partículas ───────────────────────── */

type Particle = {
  x: number;
  y: number;
  radius: number;
  speed: number;
  angle: number;
  alpha: number;
};

function createParticle(): Particle {
  return {
    x: Math.random(),
    y: Math.random(),
    radius: Math.random() * 8 + 4, // un poco más grande para que se aprecie la estrella
    speed: Math.random() * 0.7 + 0.1,
    angle: Math.random() * 2 * Math.PI,
    alpha: Math.random() * 0.35 + 0.15,
  };
}

const COUNT = 50;
const DURATION = 25_000; // 25 s, se repite
const LINK_DIST = 120;
const LINE_BUCKETS = 8; // niveles de opacidad para agrupar líneas

/** Traza una estrella de 4 puntas con lados cóncavos (forma del isotipo Novvan). */
function traceStarPath(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
) {
  const curve = r * 0.18; // controla qué tan afiladas son las puntas
  c.beginPath();
  c.moveTo(cx, cy - r); // punta superior
  c.quadraticCurveTo(cx + curve, cy - curve, cx + r, cy); // punta derecha
  c.quadraticCurveTo(cx + curve, cy + curve, cx, cy + r); // punta inferior
  c.quadraticCurveTo(cx - curve, cy + curve, cx - r, cy); // punta izquierda
  c.quadraticCurveTo(cx - curve, cy - curve, cx, cy - r); // cierre arriba
  c.closePath();
}

/** Dibuja la estrella en el sprite con brillo suave opcional. */
function starShape(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  rgb: string,
  alpha: number,
  blurSigma: number,
  nativeFilter: boolean,
) {
  c.save();
  if (blurSigma > 0 && nativeFilter) {
    c.filter = `blur(${blurSigma}px)`;
  }
  c.fillStyle = `rgba(${rgb},${alpha})`;
  traceStarPath(c, cx, cy, r);
  c.fill();
  c.restore();
}

type Sprite = { img: HTMLCanvasElement; half: number };

/** Pre-renderiza glow + estrella + centro brillante en un canvas transparente, una sola vez. */
function makeSprite(p: Particle, dpr: number, nativeFilter: boolean): Sprite {
  const half = Math.ceil(p.radius * 1.6 + 8);
  const size = half * 2;
  const img = document.createElement("canvas");
  img.width = Math.ceil(size * dpr);
  img.height = Math.ceil(size * dpr);
  const c = img.getContext("2d")!;
  c.scale(dpr, dpr);

  // Halo difuso azul
  starShape(c, half, half, p.radius * 1.35, "0,102,179", 0.22, 3, nativeFilter);
  // Estrella principal nítida (sin fondo)
  starShape(c, half, half, p.radius, "0,102,179", p.alpha, 0, nativeFilter);
  // Destello interior en las estrellas más grandes
  if (p.radius > 7) {
    starShape(c, half, half, p.radius * 0.45, "255,255,255", 0.45, 0, nativeFilter);
  }

  return { img, half };
}

function AnimatedBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const nativeFilter = typeof ctx.filter === "string";
    const particles = Array.from({ length: COUNT }, createParticle);
    const xs = new Float32Array(COUNT);
    const ys = new Float32Array(COUNT);
    const buckets: Path2D[] = [];
    const start = performance.now();

    let sprites: Sprite[] = [];
    let bg: CanvasGradient;
    let width = 0;
    let height = 0;
    let frame = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Gradiente de fondo: se crea una vez por tamaño, no por frame
      bg = ctx.createLinearGradient(0, 0, width, height);
      bg.addColorStop(0, "rgba(0,102,179,0.08)");
      bg.addColorStop(0.5, "rgba(0,58,117,0.04)");
      bg.addColorStop(1, "rgba(0,31,63,0.02)");

      sprites = particles.map((p) => makeSprite(p, dpr, nativeFilter));
    };

    const draw = (now: number) => {
      const t = ((now - start) % DURATION) / DURATION;

      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      // Posiciones
      for (let i = 0; i < COUNT; i++) {
        const p = particles[i];
        const a = p.angle + t * p.speed;
        xs[i] = (p.x + Math.cos(a) * 0.6) * width;
        ys[i] = (p.y + Math.sin(a) * 0.4) * height;
      }

      // Partículas: un drawImage por partícula, sin filtros en tiempo real
      for (let i = 0; i < COUNT; i++) {
        const s = sprites[i];
        const d = s.half * 2;
        ctx.drawImage(s.img, xs[i] - s.half, ys[i] - s.half, d, d);
      }

      // Líneas: agrupadas por nivel de opacidad → pocos stroke() por frame
      for (let b = 0; b < LINE_BUCKETS; b++) buckets[b] = new Path2D();
      const max2 = LINK_DIST * LINK_DIST;
      for (let i = 0; i < COUNT; i++) {
        for (let j = i + 1; j < COUNT; j++) {
          const dx = xs[j] - xs[i];
          const dy = ys[j] - ys[i];
          const d2 = dx * dx + dy * dy;
          if (d2 < max2) {
            const k = 1 - Math.sqrt(d2) / LINK_DIST;
            const b = Math.min(LINE_BUCKETS - 1, Math.floor(k * LINE_BUCKETS));
            buckets[b].moveTo(xs[i], ys[i]);
            buckets[b].lineTo(xs[j], ys[j]);
          }
        }
      }
      ctx.lineWidth = 0.8;
      for (let b = 0; b < LINE_BUCKETS; b++) {
        const k = (b + 0.5) / LINE_BUCKETS;
        ctx.strokeStyle = `rgba(0,102,179,${0.08 * k})`;
        ctx.stroke(buckets[b]);
      }

      frame = requestAnimationFrame(draw);
    };

    resize();
    window.addEventListener("resize", resize);
    frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0"
    />
  );
}

/* ───────────────────────── Campo con label flotante ───────────────────────── */

function Field({
  id,
  label,
  icon,
  ...props
}: { id: string; label: string; icon: ReactNode } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#0066B3]">
        {icon}
      </span>
      <input
        id={id}
        placeholder=" "
        className="peer w-full rounded-xl border border-[#0066B3] bg-white py-[18px] pl-12 pr-4 text-base text-slate-900 outline-none transition-shadow focus:border-[#003A75] focus:shadow-[0_0_0_1px_#003A75]"
        {...props}
      />
      <label
        htmlFor={id}
        className="pointer-events-none absolute left-3 top-0 -translate-y-1/2 bg-white px-1 text-xs text-[#0066B3] transition-all peer-placeholder-shown:left-11 peer-placeholder-shown:top-1/2 peer-placeholder-shown:text-base peer-placeholder-shown:text-slate-500 peer-focus:left-3 peer-focus:top-0 peer-focus:text-xs peer-focus:text-[#003A75]"
      >
        {label}
      </label>
    </div>
  );
}

const PersonIcon = (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
  </svg>
);

const LockIcon = (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z" />
  </svg>
);

const keyframes = `
@keyframes login-scale { from { transform: scale(.9) } to { transform: scale(1) } }
@keyframes login-fade  { from { opacity: 0 } to { opacity: 1 } }
@keyframes snack-in    { from { opacity: 0; transform: translateY(12px) } to { opacity: 1; transform: none } }
`;

/* ───────────────────────── Login ───────────────────────── */

export function Login() {
  const { login } = useAuth();
  const [user, setUser] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Snackbar: se oculta sola a los 4 s
  useEffect(() => {
    if (!error) return;
    const id = setTimeout(() => setError(null), 4000);
    return () => clearTimeout(id);
  }, [error]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await login(user.trim(), password);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo iniciar sesión.",
      );
      setLoading(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-white">
      <style>{keyframes}</style>
      <AnimatedBackground />

      <div
        className="relative z-10 w-full max-w-[420px] p-8"
        style={{ animation: "login-scale 750ms cubic-bezier(.175,.885,.32,1.275) both" }}
      >
        <form
          onSubmit={onSubmit}
          className="flex flex-col items-center rounded-[20px] bg-white p-10 shadow-[0_10px_25px_3px_rgba(0,0,0,0.15)]"
          style={{ animation: "login-fade 1050ms cubic-bezier(.42,0,.58,1) 450ms both" }}
        >
          <img
            src={logo}
            alt="Logo"
            className="mb-[35px] h-[150px] w-[250px] object-contain"
          />

          <h1 className="bg-gradient-to-r from-[#0066B3] to-[#003A75] bg-clip-text text-center text-[32px] font-bold leading-tight text-transparent">
            Sistema de Conciliación
          </h1>
          <p className="mt-3 text-center text-base text-[#757575]">
            Inicia sesión para continuar.
          </p>

          <div className="mt-[35px] w-full space-y-[25px]">
            <Field
              id="user"
              label="Usuario"
              icon={PersonIcon}
              value={user}
              onChange={(e) => setUser(e.target.value)}
              autoComplete="username"
              required
              autoFocus
            />
            <Field
              id="password"
              label="Contraseña"
              icon={LockIcon}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </div>

          <div className="mt-[35px] flex min-h-[66px] w-full items-center justify-center">
            {loading ? (
              <div role="status" className="flex justify-center">
                <span className="h-9 w-9 animate-spin rounded-full border-[3px] border-[#0066B3] border-t-transparent" />
                <span className="sr-only">Ingresando…</span>
              </div>
            ) : (
              <button
                type="submit"
                disabled={!user.trim() || !password}
                className="w-full rounded-xl bg-[#0066B3] px-8 py-5 text-[17px] font-semibold text-white shadow-[0_4px_10px_rgba(0,102,179,0.3)] transition hover:bg-[#005a9e] disabled:opacity-50 disabled:shadow-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#003A75]"
              >
                Iniciar sesión
              </button>
            )}
          </div>

          <p className="mt-[25px] text-center text-xs italic text-[#9E9E9E]">
            © 2026 Novvan. Todos los derechos reservados.
          </p>
        </form>
      </div>

      {error && (
        <div
          role="alert"
          className="fixed inset-x-4 bottom-4 z-20 rounded-lg bg-red-700 px-4 py-3.5 text-sm text-white shadow-lg"
          style={{ animation: "snack-in 250ms ease-out both" }}
        >
          {error}
        </div>
      )}
    </main>
  );
}