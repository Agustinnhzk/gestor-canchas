# Operación: licencias, instalador y demo online

Paso a paso de lo que hacés vos (RAM) fuera del código. Todo se corre desde la carpeta del proyecto.

---

## 1. Licencias

### 1.1 Crear las claves (una sola vez en la vida)

```bash
pnpm licencias claves
```

Crea:

| Archivo | Qué es | ¿Va a GitHub? |
|---|---|---|
| `licencias-privado/privada.key` | La que **firma** licencias. Quien la tenga puede regalar licencias. | **NUNCA.** Ya está en `.gitignore`. |
| `licencias-privado/publica.key` | Copia de la pública. | No hace falta. |
| `config/clave-publica.txt` | La pública que viaja dentro del instalador para **verificar**. | **Sí**, tiene que estar en el repo para que GitHub arme el instalador. |

**Backup:** copiá la carpeta `licencias-privado/` a un pendrive y a un lugar seguro (no a un Drive compartido). Si la perdés, tenés que generar claves nuevas, sacar un instalador nuevo y reemitir todas las licencias.

### 1.2 Emitir una licencia para un cliente

Cada licencia queda **atada a una PC**. Al abrir el programa, la pantalla de activación muestra el **código de esta PC** (por ejemplo `AB12-CD34-EF56`) con un botón para copiarlo. El cliente te lo pasa, vos emitís la licencia con ese código y él pega lo que le devolvés. Si la copia a otra PC, ahí no funciona. Si reinstala Windows o cambia de PC, el código cambia y le emitís una nueva.

La forma más cómoda es el kit del pendrive (`Emitir licencia.bat`), que pide el código de equipo. Por consola:

```bash
pnpm licencias emitir --predio "Complejo La Redonda" --equipo AB12-CD34-EF56 --plan basico --modulos torneos --soporte pago-unico --hasta 2027-12-31 --telefono 3415551234 --notas "Pagó en 2 cuotas"
```

| Opción | Valores |
|---|---|
| `--equipo` | El código de la PC del cliente (obligatorio para el programa instalado) |
| `--plan` | `basico` o `pro` |
| `--modulos` | vacío, `torneos`, `caja` o `torneos,caja` |
| `--soporte` | `pago-unico` (compra con capacitación) o `mensual` (mantenimiento) |
| `--hasta` | Hasta cuándo recibe actualizaciones y soporte (AAAA-MM-DD). Después **sigue funcionando** igual. |

Imprime un código largo. Se lo mandás por WhatsApp o mail y él lo pega en **Ajustes → Licencia** (o en la pantalla de activación la primera vez). Además queda:

- una fila en `licencias-privado/registro.csv` (tu registro de clientes, que después se importa al sistema de RAM);
- el código en `licencias-privado/emitidas/`.

### 1.3 Otros comandos

```bash
pnpm licencias lista                 # todos los clientes emitidos
pnpm licencias verificar <código>    # qué dice un código (plan, módulos, vencimiento)
```

**Cambio de plan o renovación de soporte:** emitís una licencia nueva y el cliente la pega. No se reinstala nada.

---

## 2. Instalador de Windows

No se arma en tu PC: lo arma **GitHub Actions** en una máquina Windows, así siempre sale igual.

### 2.1 Primera vez

1. Creá el repo en GitHub (por ejemplo `gestor-canchas`). Para que las **actualizaciones automáticas** lleguen a los predios, el repo tiene que ser **público** (el código queda visible; la clave privada no, porque no se sube). Si lo querés privado, avisá y se configura un token de lectura.
2. Asegurate de haber corrido `pnpm licencias claves` y de que `config/clave-publica.txt` exista.
3. Subí todo:
   ```bash
   git init
   git add .
   git commit -m "Gestor de canchas v0.1.0"
   git branch -M main
   git remote add origin https://github.com/<tu-usuario>/gestor-canchas.git
   git push -u origin main
   ```
4. Revisá con `git status` antes del commit que **no** aparezca `licencias-privado/`.

### 2.2 Sacar una versión

1. Cambiá `"version"` en el `package.json` de la raíz (por ejemplo `1.0.0`).
2. ```bash
   git commit -am "v1.0.0"
   git tag v1.0.0
   git push && git push --tags
   ```
3. En GitHub → pestaña **Actions** → "Instalador de Windows" vas a ver cómo se arma (unos 10 minutos).
4. Cuando termina, el `.exe` está en **Releases** (`Gestor-de-canchas-1.0.0-instalador.exe`).

Para probar sin publicar: Actions → "Instalador de Windows" → **Run workflow**. El `.exe` queda en "Artifacts" del run.

### 2.3 Instalar en un predio

1. Descargás el `.exe` de Releases y lo llevás en un pendrive (o lo bajan ellos).
2. Doble click → Windows puede mostrar "Windows protegió tu PC" porque el instalador no tiene firma digital paga: **Más información → Ejecutar de todas formas**.
3. Se crea el acceso directo "Gestor de canchas". Al abrir: **primer inicio** (nombre del predio, característica, usuario y PIN del dueño) → **activación** (pegar la licencia) → listo.
4. Desde Ajustes: canchas, tarifas, usuarios de empleados, carpeta extra de respaldo (ideal: pendrive o carpeta de Google Drive de escritorio).

**Dónde quedan los datos:** `%APPDATA%\Gestor de canchas\datos`. Menú **Archivo → Abrir carpeta de datos y respaldos**. Desinstalar no los borra.

**Demo en la PC del cliente:** menú **Ayuda → Abrir la demo de ventas**. Usa otra carpeta, no toca los datos reales.

### 2.4 Probar la app de escritorio en tu PC

```bash
pnpm install            # la primera vez baja Electron (~100 MB)
pnpm escritorio:demo    # ventana con datos de ejemplo
pnpm escritorio         # como un predio nuevo
```

---

## 3. Demo online (`demo-canchas.ramreparaciones.com.ar`)

Usa tu servidor de DonWeb. El subdominio **no se paga aparte**: es un registro DNS más dentro de tu dominio.

> Recomendación de seguridad antes de empezar: hoy entrás al servidor como `root` con contraseña. Conviene pasar a una clave SSH y a un usuario normal. Los pasos 3.1 y 3.2 lo hacen.

### 3.1 Clave SSH (en tu PC con Windows, PowerShell)

```powershell
ssh-keygen -t ed25519 -C "agustin-ram"
type $env:USERPROFILE\.ssh\id_ed25519.pub | ssh root@<IP-del-servidor> "mkdir -p ~/.ssh && cat >> ~/.ssh/authorized_keys"
```

Probá `ssh root@<IP>`: tiene que entrar sin pedir contraseña.

### 3.2 Usuarios en el servidor

```bash
# tu usuario para administrar
adduser agustin && usermod -aG sudo agustin
mkdir -p /home/agustin/.ssh && cp ~/.ssh/authorized_keys /home/agustin/.ssh/ && chown -R agustin:agustin /home/agustin/.ssh
# un usuario sin privilegios solo para correr la demo
adduser --system --group --home /opt/gestor-canchas canchas
```

Probá `ssh agustin@<IP>` en otra ventana. Recién cuando funcione, desactivá la contraseña y el root por SSH: en `/etc/ssh/sshd_config` poné `PasswordAuthentication no` y `PermitRootLogin no`, y `sudo systemctl restart ssh`.

### 3.3 DNS (panel de DonWeb)

Zona DNS de `ramreparaciones.com.ar` → nuevo registro **A**: nombre `demo-canchas`, valor la IP del servidor. Tarda de minutos a un par de horas.

### 3.4 Node, pnpm y el código

```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs nginx apache2-utils certbot python3-certbot-nginx git
sudo corepack enable
sudo -u canchas git clone https://github.com/<tu-usuario>/gestor-canchas.git /opt/gestor-canchas
cd /opt/gestor-canchas
sudo -u canchas env ELECTRON_SKIP_BINARY_DOWNLOAD=1 pnpm install --frozen-lockfile
sudo -u canchas pnpm build
```

### 3.5 Servicio (que quede siempre prendida)

```bash
sudo cp infra/systemd/gestor-canchas-demo*.service infra/systemd/gestor-canchas-demo-reinicio.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now gestor-canchas-demo gestor-canchas-demo-reinicio.timer
curl http://127.0.0.1:3210/api/salud     # tiene que responder "demo": true
```

### 3.6 Nginx, contraseña y HTTPS

```bash
sudo htpasswd -c /etc/nginx/.htpasswd-canchas ram       # usuario "ram" y la contraseña que le das a los clientes
sudo cp infra/nginx/demo-canchas.conf /etc/nginx/sites-available/demo-canchas
sudo ln -s /etc/nginx/sites-available/demo-canchas /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d demo-canchas.ramreparaciones.com.ar
```

Listo: `https://demo-canchas.ramreparaciones.com.ar`. Pide usuario y contraseña, no aparece en Google y cada noche a las 4 vuelve a los datos de ejemplo.

**Para el portfolio** (sin contraseña): comentá las dos líneas `auth_basic` del archivo de Nginx y `sudo systemctl reload nginx`. El reinicio nocturno y el `noindex` siguen.

**Link en la web de RAM:** en la sección de desarrollo, un botón a `https://demo-canchas.ramreparaciones.com.ar` con el texto "Probá la demo (usuario Lucas, PIN 1234)".

### 3.7 Actualizar la demo

```bash
sudo -u canchas /opt/gestor-canchas/infra/actualizar-demo.sh
```

(Para que pueda reiniciar el servicio sin pedir contraseña, agregá con `sudo visudo`: `canchas ALL=NOPASSWD: /bin/systemctl restart gestor-canchas-demo`.)
