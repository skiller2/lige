import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import type { Detection, FaceDetector } from '@mediapipe/tasks-vision';
import { NzIconModule } from 'ng-zorro-antd/icon';

import { AccesoService } from './acceso.service';

type EstadoRostro = 'iniciando' | 'buscando' | 'analizando' | 'correcto' | 'reintentar' | 'error';

// MediaPipe se sirve desde la app: angular.json copia el wasm y el modelo está en src/assets
const MEDIAPIPE_WASM = 'assets/mediapipe/wasm';
const MEDIAPIPE_MODELO = 'assets/mediapipe/models/blaze_face_short_range.tflite';

const GUIA_INICIAL = 'Poné tu cara dentro del óvalo';
const CONSEJO = 'Buscá un lugar con buena luz y sacate la gorra o los anteojos oscuros.';
// Para que la animación se llegue a ver aunque la respuesta sea inmediata
const ANALISIS_MINIMO_MS = 1200;
const CORRECTO_MS = 1000;

const esperar = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

// Verificación de la cara en el ingreso: detecta el rostro y saca la foto sola cuando está bien
// ubicado, igual que registro-asistencia-carga de front. Con la foto tomada se apaga la cámara.
@Component({
  selector: 'chat-camara-rostro',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NzIconModule],
  templateUrl: './camara-rostro.component.html',
  styleUrl: './camara-rostro.component.less'
})
export class CamaraRostroComponent implements OnDestroy {
  readonly acceso = inject(AccesoService);
  private readonly video = viewChild.required<ElementRef<HTMLVideoElement>>('video');

  readonly estado = signal<EstadoRostro>('iniciando');
  // Cuadro completo del video al sacar la foto: queda en pantalla con la cámara apagada
  readonly vista = signal('');
  // 0..1: cuánto falta para sacar la foto; se muestra llenando el anillo
  readonly progreso = signal(0);
  private readonly guia = signal(GUIA_INICIAL);
  private readonly errorCamara = signal('');

  readonly titulo = computed(() => {
    switch (this.estado()) {
      case 'iniciando': return 'Preparando la cámara…';
      case 'buscando': return this.guia();
      case 'analizando': return 'Verificando tu identidad';
      case 'correcto': return '¡Listo!';
      case 'reintentar': return 'No pudimos verificarte';
      case 'error': return 'Necesitamos la cámara';
    }
  });

  readonly mensaje = computed(() => {
    switch (this.estado()) {
      case 'analizando': return 'Esperá unos segundos…';
      case 'correcto': return 'Confirmamos que sos vos';
      case 'reintentar': {
        const intentos = this.acceso.intentosRestantes();
        const quedan = intentos ? (intentos === 1 ? ' Te queda 1 intento.' : ` Te quedan ${intentos} intentos.`) : '';
        return this.acceso.error() + quedan;
      }
      case 'error': return this.errorCamara();
      default: return CONSEJO;
    }
  });

  private stream: MediaStream | null = null;
  private detector: FaceDetector | null = null;
  private temporizador: ReturnType<typeof setTimeout> | null = null;
  private estableDesde: number | null = null;
  private destruido = false;

  constructor() {
    afterNextRender(() => this.iniciar());
  }

  ngOnDestroy(): void {
    this.destruido = true;
    this.detenerCamara();
    this.detector?.close();
    this.detector = null;
  }

  async iniciar(): Promise<void> {
    this.detenerCamara();
    this.vista.set('');
    this.reiniciarProgreso(GUIA_INICIAL);
    this.estado.set('iniciando');

    // Sin HTTPS (salvo localhost) el navegador no expone la cámara
    if (!navigator.mediaDevices?.getUserMedia) {
      this.mostrarError('La cámara no está disponible en este navegador. Abrí la app desde Chrome o Safari actualizado.');
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      // El permiso se puede aceptar después de haber salido de la pantalla
      if (this.destruido) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      this.stream = stream;
      // El sistema puede cortar la cámara (otra aplicación, permiso quitado); detenerCamara() no dispara 'ended'
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (this.stream === stream) this.mostrarError('Se cortó la cámara. Cerrá las otras aplicaciones que la estén usando.');
      });
      const video = this.video().nativeElement;
      video.srcObject = stream;
      await video.play();
    } catch (err: any) {
      if (this.destruido) return;
      console.error('[acceso] Error al iniciar la cámara', err);
      this.mostrarError(this.mensajeCamara(err));
      return;
    }

    try {
      const detector = this.detector ?? await this.crearDetector();
      // Se salió de la pantalla, o la cámara se cortó y se reintentó mientras se cargaba
      if (this.destruido || this.stream !== stream) {
        if (detector !== this.detector) detector.close();
        return;
      }
      this.detector = detector;
    } catch (err) {
      if (this.destruido || this.stream !== stream) return;
      console.error('[acceso] Error al iniciar la detección de rostro', err);
      this.mostrarError('No pudimos preparar la verificación. Revisá tu conexión.');
      return;
    }

    this.estado.set('buscando');
    this.programarDeteccion();
  }

  // Import dinámico: MediaPipe se descarga recién en esta pantalla. Las direcciones van completas
  // porque en producción la app está en /chat/
  private async crearDetector(): Promise<FaceDetector> {
    const { FaceDetector, FilesetResolver } = await import('@mediapipe/tasks-vision');
    const fileset = await FilesetResolver.forVisionTasks(new URL(MEDIAPIPE_WASM, document.baseURI).href);
    const opciones = (delegate: 'GPU' | 'CPU') => ({
      baseOptions: { modelAssetPath: new URL(MEDIAPIPE_MODELO, document.baseURI).href, delegate },
      runningMode: 'VIDEO' as const,
      minDetectionConfidence: this.acceso.deteccion()!.confianzaMinimaDeteccion
    });
    // La GPU es más rápida pero no está en todos los dispositivos
    try {
      return await FaceDetector.createFromOptions(fileset, opciones('GPU'));
    } catch {
      return await FaceDetector.createFromOptions(fileset, opciones('CPU'));
    }
  }

  private programarDeteccion(): void {
    this.temporizador = setTimeout(() => this.detectar(), this.acceso.deteccion()!.intervaloDeteccionMs);
  }

  // Con el rostro bien ubicado avanza el anillo y, al completarse, saca la foto; si no, indica qué
  // corregir y vuelve a cero
  private detectar(): void {
    if (this.estado() !== 'buscando' || !this.detector) return;

    const video = this.video().nativeElement;
    if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      const ahora = performance.now();
      let detections: Detection[];
      try {
        detections = this.detector.detectForVideo(video, ahora).detections;
      } catch (err) {
        // Por ejemplo, si el teléfono le quita la GPU: al reintentar se crea un detector nuevo
        console.error('[acceso] Error al detectar el rostro', err);
        this.detector.close();
        this.detector = null;
        this.mostrarError('Se interrumpió la verificación.');
        return;
      }
      const correccion = this.evaluarRostro(detections, video.videoWidth, video.videoHeight);

      if (correccion) {
        this.reiniciarProgreso(correccion);
      } else {
        this.guia.set('Quedate así…');
        this.estableDesde ??= ahora;
        this.progreso.set(Math.min((ahora - this.estableDesde) / this.acceso.deteccion()!.tiempoEstableMs, 1));
        if (this.progreso() >= 1) {
          this.analizar();
          return;
        }
      }
    }
    this.programarDeteccion();
  }

  // Qué tiene que corregir la persona, o null si el rostro está bien ubicado
  private evaluarRostro(detections: Detection[], ancho: number, alto: number): string | null {
    if (detections.length > 1) return 'Tiene que aparecer solo tu cara';
    const caja = detections[0]?.boundingBox;
    if (!caja) return GUIA_INICIAL;

    // Las proporciones son sobre el cuadrado central del video, que es la foto que se manda
    const { tamanioMinimoRostro, desvioMaximoCentro } = this.acceso.deteccion()!;
    const lado = Math.min(ancho, alto);
    if (caja.width / lado < tamanioMinimoRostro) return 'Acercate un poco';

    const desvioX = Math.abs(caja.originX + caja.width / 2 - ancho / 2) / lado;
    const desvioY = Math.abs(caja.originY + caja.height / 2 - alto / 2) / lado;
    if (desvioX > desvioMaximoCentro || desvioY > desvioMaximoCentro) return 'Centrá tu cara en el óvalo';

    return null;
  }

  private async analizar(): Promise<void> {
    const { videoWidth, videoHeight } = this.video().nativeElement;
    const { ladoFoto } = this.acceso.deteccion()!;
    const lado = Math.min(videoWidth, videoHeight);
    const foto = this.capturar(lado, lado, ladoFoto, ladoFoto);
    this.vista.set(this.capturar(videoWidth, videoHeight, videoWidth, videoHeight));
    this.estado.set('analizando');
    this.detenerCamara();

    // Si no se puede seguir (aviso o verificación vencida), el servicio cambia de pantalla
    const [correcto] = await Promise.all([this.acceso.verificarRostro(foto), esperar(ANALISIS_MINIMO_MS)]);
    if (this.destruido) return;
    if (!correcto) {
      this.estado.set('reintentar');
      return;
    }
    this.estado.set('correcto');
    await esperar(CORRECTO_MS);
    if (!this.destruido) this.acceso.pedirVinculacion();
  }

  // Recorte central del video de ancho x alto, sin espejar, llevado al tamaño pedido
  private capturar(ancho: number, alto: number, anchoFoto: number, altoFoto: number): string {
    const video = this.video().nativeElement;
    const canvas = document.createElement('canvas');
    canvas.width = anchoFoto;
    canvas.height = altoFoto;
    canvas.getContext('2d')?.drawImage(video,
      (video.videoWidth - ancho) / 2, (video.videoHeight - alto) / 2, ancho, alto,
      0, 0, anchoFoto, altoFoto);
    return canvas.toDataURL('image/jpeg', 0.85);
  }

  private reiniciarProgreso(guia: string): void {
    this.guia.set(guia);
    this.estableDesde = null;
    this.progreso.set(0);
  }

  private mostrarError(mensaje: string): void {
    this.detenerCamara();
    this.errorCamara.set(mensaje);
    this.estado.set('error');
  }

  private detenerCamara(): void {
    if (this.temporizador) clearTimeout(this.temporizador);
    this.temporizador = null;
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = null;
  }

  private mensajeCamara(err: any): string {
    if (err?.name === 'NotAllowedError')
      return 'Permití el uso de la cámara desde el candado que está junto a la dirección o, si instalaste la app, desde los ajustes del teléfono.';
    if (err?.name === 'NotFoundError')
      return 'No encontramos una cámara en este dispositivo. Ingresá desde tu celular.';
    return 'No pudimos encender la cámara. Cerrá las otras aplicaciones que la estén usando.';
  }
}
