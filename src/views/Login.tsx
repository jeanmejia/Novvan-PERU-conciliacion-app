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
import estrella from "../assets/Novvan_Star_Bright_Blue.png";

/* ───────────────────────── Estrellas animadas del panel de marca ───────────────────────── */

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
    radius: Math.random() * 8 + 4,
    speed: Math.random() * 0.7 + 0.1,
    angle: Math.random() * 2 * Math.PI,
    alpha: Math.random() * 0.35 + 0.15,
  };
}

const COUNT = 40;
const DURATION = 25_000; // 25 s, se repite
const LINK_DIST = 120;
const LINE_BUCKETS = 8; // niveles de opacidad para agrupar líneas
/** Celeste de la estrella Novvan, sobre el azul marino del panel. */
const RGB = "127,191,204";

/** Traza una estrella de 4 puntas con lados cóncavos (forma del isotipo Novvan). */
function traceStarPath(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
) {
  const curve = r * 0.18; // controla qué tan afiladas son las puntas
  c.beginPath();
  c.moveTo(cx, cy - r);
  c.quadraticCurveTo(cx + curve, cy - curve, cx + r, cy);
  c.quadraticCurveTo(cx + curve, cy + curve, cx, cy + r);
  c.quadraticCurveTo(cx - curve, cy + curve, cx - r, cy);
  c.quadraticCurveTo(cx - curve, cy - curve, cx, cy - r);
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
  if (blurSigma > 0 && nativeFilter) c.filter = `blur(${blurSigma}px)`;
  c.fillStyle = `rgba(${rgb},${alpha})`;
  traceStarPath(c, cx, cy, r);
  c.fill();
  c.restore();
}

type Sprite = { img: HTMLCanvasElement; half: number };

/** Pre-renderiza halo + estrella + centro brillante en un canvas transparente, una sola vez. */
function makeSprite(p: Particle, dpr: number, nativeFilter: boolean): Sprite {
  const half = Math.ceil(p.radius * 1.6 + 8);
  const size = half * 2;
  const img = document.createElement("canvas");
  img.width = Math.ceil(size * dpr);
  img.height = Math.ceil(size * dpr);
  const c = img.getContext("2d")!;
  c.scale(dpr, dpr);
  starShape(c, half, half, p.radius * 1.35, RGB, 0.2, 3, nativeFilter);
  starShape(c, half, half, p.radius, RGB, p.alpha, 0, nativeFilter);
  if (p.radius > 7)
    starShape(
      c,
      half,
      half,
      p.radius * 0.45,
      "255,255,255",
      0.45,
      0,
      nativeFilter,
    );
  return { img, half };
}

/**
 * Estrellas que se mueven y se unen con líneas, del tamaño del contenedor.
 * Con "reducir movimiento" activado en el sistema se dibujan una sola vez, quietas.
 */
function Estrellas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const caja = canvas?.parentElement;
    if (!canvas || !ctx || !caja) return;

    const quieto = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const nativeFilter = typeof ctx.filter === "string";
    const particles = Array.from({ length: COUNT }, createParticle);
    const xs = new Float32Array(COUNT);
    const ys = new Float32Array(COUNT);
    const buckets: Path2D[] = [];
    const start = performance.now();

    let sprites: Sprite[] = [];
    let width = 0;
    let height = 0;
    let frame = 0;

    const draw = (now: number) => {
      const t = ((now - start) % DURATION) / DURATION;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < COUNT; i++) {
        const p = particles[i];
        const a = p.angle + t * p.speed;
        xs[i] = (p.x + Math.cos(a) * 0.6) * width;
        ys[i] = (p.y + Math.sin(a) * 0.4) * height;
      }
      for (let i = 0; i < COUNT; i++) {
        const s = sprites[i];
        const d = s.half * 2;
        ctx.drawImage(s.img, xs[i] - s.half, ys[i] - s.half, d, d);
      }

      // Líneas agrupadas por nivel de opacidad: pocos stroke() por frame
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
        ctx.strokeStyle = `rgba(${RGB},${0.18 * ((b + 0.5) / LINE_BUCKETS)})`;
        ctx.stroke(buckets[b]);
      }

      if (!quieto) frame = requestAnimationFrame(draw);
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = caja.clientWidth;
      height = caja.clientHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      sprites = particles.map((p) => makeSprite(p, dpr, nativeFilter));
      if (quieto) draw(start);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(caja);
    if (!quieto) frame = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0"
    />
  );
}

/* ───────────────────────── Campo con label flotante ───────────────────────── */

function Field({
  id,
  label,
  icon,
  accion,
  ...props
}: {
  id: string;
  label: string;
  icon: ReactNode;
  /** Botón al final del campo (mostrar contraseña). */ accion?: ReactNode;
} & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#0066B3]">
        {icon}
      </span>
      <input
        id={id}
        placeholder=" "
        className={`peer w-full rounded-xl border border-slate-300 bg-white py-4 pl-12 text-base text-slate-900 outline-none transition-shadow focus:border-[#0066B3] focus:shadow-[0_0_0_1px_#0066B3] ${
          accion ? "pr-12" : "pr-4"
        }`}
        {...props}
      />
      <label
        htmlFor={id}
        className="pointer-events-none absolute left-3 top-0 -translate-y-1/2 bg-white px-1 text-xs text-[#0066B3] transition-all peer-placeholder-shown:left-11 peer-placeholder-shown:top-1/2 peer-placeholder-shown:text-base peer-placeholder-shown:text-slate-500 peer-focus:left-3 peer-focus:top-0 peer-focus:text-xs peer-focus:text-[#003A75]"
      >
        {label}
      </label>
      {accion && (
        <span className="absolute right-2 top-1/2 -translate-y-1/2">
          {accion}
        </span>
      )}
    </div>
  );
}

const PersonIcon = (
  <svg
    width="22"
    height="22"
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
  >
    <path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z" />
  </svg>
);

const LockIcon = (
  <svg
    width="22"
    height="22"
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
  >
    <path d="M18 8h-1V6c0-2.76-2.24-5-5-5S7 3.24 7 6v2H6c-1.1 0-2 .9-2 2v10c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V10c0-1.1-.9-2-2-2zm-6 9c-1.1 0-2-.9-2-2s.9-2 2-2 2 .9 2 2-.9 2-2 2zm3.1-9H8.9V6c0-1.71 1.39-3.1 3.1-3.1 1.71 0 3.1 1.39 3.1 3.1v2z" />
  </svg>
);

const OjoIcon = ({ tachado }: { tachado: boolean }) => (
  <svg
    width="22"
    height="22"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
    {tachado && <path d="M4 4l16 16" />}
  </svg>
);

const keyframes = `
@keyframes login-fade { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: none } }
@keyframes snack-in   { from { opacity: 0; transform: translateY(12px) } to { opacity: 1; transform: none } }
@media (prefers-reduced-motion: reduce) { .login-anim { animation: none !important } }
`;

/* ───────────────────────── Login ───────────────────────── */

/** Pantalla dividida: panel de marca a la izquierda (arriba en celular) y formulario a la derecha. */
export function Login() {
  const { login } = useAuth();
  const [user, setUser] = useState("");
  const [password, setPassword] = useState("");
  const [verClave, setVerClave] = useState(false);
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
    <main className="flex min-h-screen flex-col bg-white lg:flex-row">
      <style>{keyframes}</style>

      {/* Panel de marca: el nombre del sistema, igual que en el encabezado de la app */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#003A75] via-[#002B57] to-[#001F3F] px-6 py-6 text-white lg:flex lg:w-[45%] lg:flex-col lg:justify-between lg:p-12">
        <Estrellas />
        <img
          src={estrella}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute -right-10 top-10 hidden w-[520px] max-w-[90%] opacity-90 lg:block"
        />
        <p className="relative hidden text-sm font-semibold tracking-[0.3em] text-[#7FBFCC] lg:block"></p>
        <div className="relative">
          <h1 className="text-xl font-bold leading-tight sm:text-2xl lg:text-4xl">
            Sistema de Conciliación
            <br className="hidden lg:block" />
          </h1>
          <p className="mt-1 text-sm font-medium uppercase tracking-wide text-[#7FBFCC] lg:mt-3 lg:text-base">
            COSAC / Corredores complementarios
          </p>
          <p className="mt-6 hidden max-w-md text-base leading-relaxed text-white/80 lg:block"></p>
        </div>
        {/* Version from package.json and build number from git, both set at build time: see CHANGELOG.md */}
        <div className="relative hidden text-xs text-white/60 lg:block">
          <p>Versión {__VERSION__}</p>
          <p className="mt-0.5 text-white/40">Build {__BUILD__}</p>
        </div>
      </section>

      {/* Formulario */}
      <section className="flex flex-1 items-start justify-center px-6 py-10 sm:px-10 lg:items-center">
        <form
          onSubmit={onSubmit}
          className="login-anim w-full max-w-sm"
          style={{ animation: "login-fade 500ms ease-out both" }}
        >
          <img src={logo} alt="Novvan" className="h-10 w-auto" />

          <h2 className="mt-10 text-2xl font-bold text-slate-900">
            Inicia sesión
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Ingresa con tu usuario del sistema.
          </p>

          <div className="mt-8 space-y-5">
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
              type={verClave ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
              accion={
                <button
                  type="button"
                  onClick={() => setVerClave((v) => !v)}
                  aria-label={
                    verClave ? "Ocultar contraseña" : "Mostrar contraseña"
                  }
                  aria-pressed={verClave}
                  title={verClave ? "Ocultar contraseña" : "Mostrar contraseña"}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#0066B3]"
                >
                  <OjoIcon tachado={verClave} />
                </button>
              }
            />
          </div>

          <div className="mt-8 flex min-h-[56px] items-center justify-center">
            {loading ? (
              <div role="status" className="flex justify-center">
                <span className="h-9 w-9 animate-spin rounded-full border-[3px] border-[#0066B3] border-t-transparent" />
                <span className="sr-only">Ingresando…</span>
              </div>
            ) : (
              <button
                type="submit"
                disabled={!user.trim() || !password}
                className="w-full rounded-xl bg-[#0066B3] px-8 py-4 text-base font-semibold text-white shadow-[0_4px_10px_rgba(0,102,179,0.3)] transition hover:bg-[#005a9e] disabled:opacity-50 disabled:shadow-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#003A75]"
              >
                Iniciar sesión
              </button>
            )}
          </div>

          <p className="mt-12 text-center text-xs text-slate-400">
            © 2026 Novvan. Todos los derechos reservados.
          </p>
        </form>
      </section>

      {error && (
        <div
          role="alert"
          className="login-anim fixed inset-x-4 bottom-4 z-20 rounded-lg bg-red-700 px-4 py-3.5 text-sm text-white shadow-lg sm:left-auto sm:right-6 sm:w-96"
          style={{ animation: "snack-in 250ms ease-out both" }}
        >
          {error}
        </div>
      )}
    </main>
  );
}
