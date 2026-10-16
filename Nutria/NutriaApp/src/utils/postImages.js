// src/utils/postImages.js
//
// Um post pode ter várias fotos. `image_url` continua sendo a foto de capa
// (usada em grids, denúncias etc.) e `image_urls` guarda todas, em ordem.
// Posts antigos/de uma foto só têm `image_urls` nulo.

export const MAX_POST_PHOTOS = 5;

export function getPostImages(post) {
  if (Array.isArray(post?.image_urls) && post.image_urls.length > 0) {
    return post.image_urls;
  }
  return post?.image_url ? [post.image_url] : [];
}
