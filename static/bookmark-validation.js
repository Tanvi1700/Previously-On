(() => {
  const maxPhoto = 10 * 1024 * 1024;
  const photo = document.getElementById('photo');
  function photoError(file) {
    if (!file) return 'Choose a JPG or PNG photo.';
    if (!/\.(jpe?g|png)$/i.test(file.name) || !['image/jpeg', 'image/png'].includes(file.type))
      return 'Only JPG and PNG photos are accepted.';
    if (!file.size || file.size > maxPhoto) return 'Choose a photo smaller than 10 MB.';
    return '';
  }
  photo?.addEventListener('change', event => {
    if (!photo.files.length) return;
    const error = photoError(photo.files[0]);
    if (error) {
      photo.value = '';
      document.getElementById('photoPreview').replaceChildren();
      document.getElementById('photoFileName').textContent = 'No photo selected';
      const status = document.getElementById('saveStatus');
      status.textContent = error;
      status.classList.add('error');
      event.stopImmediatePropagation();
    }
  }, true);

  window.validateBookmarkInput = (title, page, image, method) => {
    if (!title || title.length > 200 || !/[\p{L}\p{N}]/u.test(title) || /[<>\p{C}]/u.test(title))
      return 'Enter a book title of up to 200 characters without markup or control characters.';
    if (method === 'page' && !/^[0-9]{1,5}$/.test(page) || method === 'page' && Number(page) < 1)
      return 'Enter a whole page number from 1 to 99999.';
    if (method === 'photo') return photoError(image);
    return '';
  };

})();
