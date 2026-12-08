export function archivoADataUrl(archivo: File, maximo = 512): Promise<string> {
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onerror = () => reject(new Error("No se pudo leer la imagen"));
    lector.onload = () => {
      const imagen = new Image();
      imagen.onload = () => {
        const escala = Math.min(1, maximo / Math.max(imagen.width, imagen.height));
        const lienzo = document.createElement("canvas");
        lienzo.width = Math.max(1, Math.round(imagen.width * escala));
        lienzo.height = Math.max(1, Math.round(imagen.height * escala));
        const contexto = lienzo.getContext("2d");
        if (!contexto) {
          reject(new Error("No se pudo procesar la imagen"));
          return;
        }
        contexto.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
        resolve(lienzo.toDataURL("image/jpeg", 0.82));
      };
      imagen.onerror = () => reject(new Error("La imagen no es válida"));
      imagen.src = String(lector.result);
    };
    lector.readAsDataURL(archivo);
  });
}

export function capturarFotograma(
  video: HTMLVideoElement | null,
  maximo = 480,
  espejo = false,
): string | null {
  if (!video || video.videoWidth === 0) return null;
  const escala = Math.min(1, maximo / video.videoWidth);
  const lienzo = document.createElement("canvas");
  lienzo.width = Math.max(1, Math.round(video.videoWidth * escala));
  lienzo.height = Math.max(1, Math.round(video.videoHeight * escala));
  const contexto = lienzo.getContext("2d");
  if (!contexto) return null;
  if (espejo) {
    contexto.translate(lienzo.width, 0);
    contexto.scale(-1, 1);
  }
  contexto.drawImage(video, 0, 0, lienzo.width, lienzo.height);
  return lienzo.toDataURL("image/jpeg", 0.72);
}

export function dataUrlABlob(dataUrl: string): Blob {
  const [meta, datos] = dataUrl.split(",");
  const mime = /data:(.*?);/.exec(meta ?? "")?.[1] ?? "image/jpeg";
  const binario = atob(datos ?? "");
  const bytes = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i += 1) bytes[i] = binario.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}
