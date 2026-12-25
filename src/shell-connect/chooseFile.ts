/** The pictures that a page can take. */
export const PICTURES = '.jpg,.jpeg,.png,.webp,.gif,.bmp';

/** Opens the file window of the system. It needs a click of the user just before. */
export function chooseFile(accept: string, done: (file: File) => void): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = accept;
  input.onchange = () => { if (input.files?.[0]) done(input.files[0]); };
  input.click();
}
