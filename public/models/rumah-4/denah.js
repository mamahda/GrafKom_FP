// Memuat denah.json (satu sumber data untuk Three.js dan script Blender)
export default await (await fetch(new URL('./denah.json', import.meta.url))).json();
