// src/utils/uploads.js
//
// Lê um arquivo local (uri) para enviar ao Storage do Supabase ou à IA.

// Lê o arquivo e devolve o texto base64 (SEM o prefixo "data:image/jpeg;base64,").
// É a forma de mandar uma imagem dentro de um JSON — usada pelas funções de IA
// (analyze-meal e analyze-pantry-photo).
// Upload via XHR+FileReader (único método confiável no Hermes)
export function uriToBase64(uri) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.onload = () => {
      const reader = new FileReader();
      reader.onloadend = () => {
        // reader.result é "data:image/jpeg;base64,AAAA..." — pegamos só o que vem depois da vírgula
        resolve(reader.result.split(',')[1]);
      };
      reader.onerror = reject;
      reader.readAsDataURL(xhr.response);
    };
    xhr.onerror = reject;
    xhr.open('GET', uri);
    xhr.responseType = 'blob';
    xhr.send();
  });
}

// Lê o arquivo e devolve os bytes (Uint8Array), formato que o Storage do Supabase aceita.
// Reaproveita uriToBase64 para não duplicar a leitura do arquivo.
export async function uriToBytes(uri) {
  const base64 = await uriToBase64(uri);
  const binary = atob(base64);
  const arr = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) arr[i] = binary.charCodeAt(i);
  return arr;
}
