# 🎾 Mi Tenis

Web app instalable (PWA) para registrar rivales, partidos, resultados y estadísticas. Sin build: son archivos estáticos.

## Probar en local (modo local, datos solo en ese navegador)

```bash
python3 -m http.server 8765
```
Abre http://localhost:8765

## Pasar a la nube (acceso desde móvil y ordenador)

### 1. Base de datos (Supabase, gratis)
1. Crea un proyecto en https://supabase.com
2. **SQL Editor** → pega el contenido de `supabase.sql` → Run.
3. **Project Settings → API**: copia `Project URL` y la clave `anon public` a `config.js`.
4. **Authentication → Providers → Email**: si no quieres confirmar por email, desactiva "Confirm email".
5. Crea tu cuenta desde la propia app y después desactiva **Allow new users to sign up** para que nadie más pueda registrarse.

> La clave `anon` es pública por diseño; los datos están protegidos por las políticas RLS de `supabase.sql` (cada usuario solo ve sus filas).

### 2. Publicar la web (gratis)
Sube esta carpeta a **Netlify** (arrastrar y soltar en https://app.netlify.com/drop), Vercel o GitHub Pages. Te dará una URL https.

### 3. Instalar en el móvil
- iPhone: Safari → Compartir → "Añadir a pantalla de inicio".
- Android: Chrome → menú → "Instalar aplicación".

## Uso
- **+** añade un partido (o un rival, desde la pestaña Rivales). Al escribir un rival nuevo en un partido se crea su ficha automáticamente.
- Resultado: escribe los sets con tus juegos primero, p. ej. `6-4 3-6 7-5`; la victoria/derrota se calcula sola.
- Estado "Programado" para partidos futuros; edítalo luego a "Jugado" y añade el resultado.
