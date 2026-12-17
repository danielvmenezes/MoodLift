"use client";

import { useEffect, useRef } from "react";
import { useTodaysMood } from "@/lib/checkins";
import { useBackgroundCovered, useStill } from "@/lib/still";
import styles from "./WaveBackground.module.css";

const VERTEX_SHADER = `
attribute vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

// XMB-style waves: a deep-ocean gradient, broad translucent sheets (PSP)
// and thin glowing ribbons (PS3), all drifting slowly.
const FRAGMENT_SHADER = `
precision mediump float;

uniform float uTime;
uniform vec2 uResolution;
uniform vec3 uTint; // the accent colour, which follows today's mood

const vec3 TOP = vec3(0.024, 0.075, 0.082);    // #061315
const vec3 BOTTOM = vec3(0.051, 0.184, 0.192); // #0d2f31

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

float bloom(vec2 uv, vec2 center, float size) {
  vec2 d = uv - center;
  return exp(-dot(d, d) / size);
}

void main() {
  vec2 uv = gl_FragCoord.xy / uResolution;
  float aspect = uResolution.x / uResolution.y;
  // Keep wave wavelength similar on tall phones and wide desktops.
  float x = uv.x * mix(1.0, aspect, 0.55);
  float t = uTime;

  vec3 col = mix(BOTTOM, TOP, smoothstep(0.0, 1.0, uv.y));

  // Soft cyan light pools for the glass to pick up.
  vec2 auv = vec2(uv.x * aspect, uv.y);
  col += uTint * 0.10 * bloom(auv, vec2(0.15 * aspect, 0.22 + 0.04 * sin(t * 0.21)), 0.08);
  col += uTint * 0.07 * bloom(auv, vec2(0.88 * aspect, 0.72 + 0.05 * cos(t * 0.17)), 0.06);

  // Broad translucent sheets — brightest at their crest, fading downward.
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float y = 0.40 + fi * 0.07
      + 0.07 * sin(x * (1.3 + fi * 0.35) + t * (0.12 + fi * 0.03) + fi * 2.1)
      + 0.025 * sin(x * 3.2 - t * 0.09 + fi);
    float below = y - uv.y;
    float edge = smoothstep(-0.004, 0.004, below);
    float sheet = edge * exp(-max(below, 0.0) * 5.5);
    col += 0.5 * uTint * sheet * 0.075;
    col += uTint * exp(-abs(below) * 120.0) * 0.06;
  }

  // Thin glowing ribbons.
  for (int i = 0; i < 5; i++) {
    float fi = float(i);
    float y = 0.44 + fi * 0.014
      + 0.085 * sin(x * 1.6 + t * (0.16 + fi * 0.025) + fi * 0.9)
      + 0.03 * sin(x * 3.7 - t * (0.11 + fi * 0.02) + fi * 1.7);
    float d = abs(uv.y - y);
    float core = exp(-d * 260.0);
    float glow = exp(-d * 32.0);
    col += uTint * (core * 0.28 + glow * 0.035) * (0.6 + 0.4 * sin(fi * 1.3 + t * 0.3));
  }

  // Dither to avoid banding in the dark gradient.
  col += (hash(gl_FragCoord.xy) - 0.5) / 255.0;

  gl_FragColor = vec4(col, 1.0);
}
`;

// Render below device resolution; the waves are soft and upscale cleanly.
const RESOLUTION_SCALE = 0.6;
const MAX_PIXEL_RATIO = 1.25;
// Frame drawn when motion is reduced.
const STATIC_TIME = 14;
// The waves move slowly; 24fps looks identical for far less GPU work, including
// re-blurring every glass surface that sits on top of the canvas.
const FRAME_INTERVAL_MS = 1000 / 24;

// How much of the way to a new tint each frame moves: about two seconds in all.
const TINT_EASE = 0.06;

/** The page's --accent as 0–1 RGB. */
function accentColor(): number[] {
  const hex = getComputedStyle(document.documentElement).getPropertyValue("--accent").trim();
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
}

/** Starts compiling without waiting for it: asking how it went blocks the page. */
function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return shader;
}

/**
 * Calls `then` once the program is ready. The first visit can take over a
 * second to compile, so where the browser can do it in the background the page
 * stays responsive and the CSS gradient shows until then.
 */
function whenLinked(gl: WebGLRenderingContext, program: WebGLProgram, then: (ok: boolean) => void) {
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  let timer: ReturnType<typeof setTimeout> | undefined;
  const check = () => {
    if (parallel && !gl.isContextLost() && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) {
      timer = setTimeout(check, 16);
      return;
    }
    then(gl.getProgramParameter(program, gl.LINK_STATUS) === true);
  };
  check();
  return () => clearTimeout(timer);
}

export default function WaveBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // The person's own pause switch (Profile), on top of the system setting.
  const still = useStill();
  // Nothing to see while the full-screen check-in is up, so don't draw.
  const covered = useBackgroundCovered();
  const stillRef = useRef(still);
  const applyRef = useRef<() => void>(() => {});
  const mood = useTodaysMood();
  const tintRef = useRef<number[] | null>(null);

  useEffect(() => {
    stillRef.current = still || covered;
    applyRef.current();
  }, [still, covered]);

  useEffect(() => {
    // Sets the accent for the whole app (globals.css); the waves ease to it.
    if (mood) document.documentElement.dataset.mood = mood;
    else delete document.documentElement.dataset.mood;
    tintRef.current = accentColor();
    applyRef.current();
  }, [mood]);

  useEffect(() => {
    // Lets CSS stop other ambient motion too (the orb's glow).
    document.documentElement.toggleAttribute("data-still", still);
  }, [still]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext("webgl", {
      antialias: false,
      alpha: false,
      powerPreference: "low-power",
    });
    const vs = gl && compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = gl && compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    const program = gl && vs && fs ? gl.createProgram() : null;

    if (!gl || !vs || !fs || !program) {
      canvas.dataset.wave = "fallback";
      return;
    }

    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);

    let stop = () => {};
    const cancel = whenLinked(gl, program, (ok) => {
      if (ok) stop = run(canvas, gl, program);
      else {
        console.error(gl.getProgramInfoLog(program), gl.getShaderInfoLog(vs), gl.getShaderInfoLog(fs));
        canvas.dataset.wave = "fallback";
      }
    });

    return () => {
      cancel();
      stop();
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };

    /** Draws until the returned function is called. */
    function run(canvas: HTMLCanvasElement, gl: WebGLRenderingContext, program: WebGLProgram) {
      gl.useProgram(program);

      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const position = gl.getAttribLocation(program, "aPosition");
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

      const uTime = gl.getUniformLocation(program, "uTime");
      const uTint = gl.getUniformLocation(program, "uTint");
      const uResolution = gl.getUniformLocation(program, "uResolution");

      canvas.dataset.wave = "webgl";

      let frame = 0;
      let lastDraw = -Infinity;
      let lastTime = STATIC_TIME;
      let start = performance.now();
      const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

      let tint = tintRef.current ?? accentColor();
      const draw = (time: number, ease = 1) => {
        const target = tintRef.current ?? tint;
        tint = tint.map((v, i) => v + (target[i] - v) * ease);
        gl.uniform3f(uTint, tint[0], tint[1], tint[2]);
        gl.uniform1f(uTime, time);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      };

      const resize = () => {
        const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO) * RESOLUTION_SCALE;
        const width = Math.max(1, Math.round(canvas.clientWidth * ratio));
        const height = Math.max(1, Math.round(canvas.clientHeight * ratio));
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
          gl.viewport(0, 0, width, height);
        }
        gl.uniform2f(uResolution, width, height);
        if (motionQuery.matches) draw(STATIC_TIME);
        else if (stillRef.current) draw(lastTime);
      };

      const loop = (now: number) => {
        if (now - lastDraw >= FRAME_INTERVAL_MS) {
          lastDraw = now;
          lastTime = STATIC_TIME + (now - start) / 1000;
          draw(lastTime, TINT_EASE);
        }
        frame = requestAnimationFrame(loop);
      };

      const applyMotionPreference = () => {
        cancelAnimationFrame(frame);
        if (motionQuery.matches) {
          canvas.dataset.waveAnimating = "false";
          draw(STATIC_TIME);
        } else if (stillRef.current) {
          // Paused by choice: hold the current frame rather than jump.
          canvas.dataset.waveAnimating = "false";
          draw(lastTime);
        } else {
          canvas.dataset.waveAnimating = "true";
          // Carry on from the held frame instead of skipping ahead.
          start = performance.now() - (lastTime - STATIC_TIME) * 1000;
          frame = requestAnimationFrame(loop);
        }
      };

      const observer = new ResizeObserver(resize);
      observer.observe(canvas);
      resize();
      applyMotionPreference();
      applyRef.current = applyMotionPreference;
      motionQuery.addEventListener("change", applyMotionPreference);

      return () => {
        applyRef.current = () => {};
        cancelAnimationFrame(frame);
        observer.disconnect();
        motionQuery.removeEventListener("change", applyMotionPreference);
        gl.deleteBuffer(buffer);
      };
    }
  }, []);

  return <canvas ref={canvasRef} className={styles.canvas} aria-hidden="true" data-testid="wave" />;
}
