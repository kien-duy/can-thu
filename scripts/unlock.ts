// Biến một tài khoản có sẵn thành tài khoản test mở khoá hết. Chạy trên máy của chủ dự án, không có trên site.
//
//   npm run unlock -- <email Google | id người chơi | tên hiện>   [--yes] [--keep-boards] [--db <thư mục PGlite>]
//   npm run unlock                                                  (không có đích: in 10 người chơi gần nhất)
//
// Có DATABASE_URL thì nối Postgres đó (Neon), không thì PGlite ở .data/pglite (hoặc PGLITE_DIR, hoặc --db),
// giống hệt server (server/db/client.ts), chạy migration trước. Xem DEPLOY.md, mục "Tài khoản test mở khoá hết".
import { createInterface } from 'node:readline/promises'
import path from 'node:path'
import { closeDb, getDb } from '../server/db/client'
import { FolderInUse } from '../server/db/lock'
import { applyUnlock, describePlan, findUser, planUnlock, recentPlayers } from '../server/unlock'

const USAGE = 'Cách dùng: npm run unlock -- <email | id người chơi | tên hiện> [--yes] [--keep-boards] [--db <thư mục PGlite>]'

function parseArgs(argv: string[]) {
  const out = { target: '', yes: false, keepBoards: false, db: undefined as string | undefined, help: false }
  const rest: string[] = []
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!
    if (a === '--yes' || a === '-y') out.yes = true
    else if (a === '--keep-boards') out.keepBoards = true
    else if (a === '--help' || a === '-h') out.help = true
    else if (a === '--db') out.db = argv[++i]
    else if (a.startsWith('--db=')) out.db = a.slice(5)
    else if (a.startsWith('-')) throw new Error(`Không hiểu tuỳ chọn ${a}. ${USAGE}`)
    else rest.push(a)
  }
  out.target = rest.join(' ') // tên hiện có khoảng trắng: "Cần thủ 4821" không cần ngoặc
  return out
}

/** Chỉ in host của Postgres, không bao giờ in mật khẩu. */
function where(): string {
  const url = process.env.DATABASE_URL
  if (url) {
    try {
      return `Postgres ${new URL(url).host}`
    } catch {
      return 'Postgres (DATABASE_URL)'
    }
  }
  const dir = process.env.PGLITE_DIR || path.join(process.cwd(), '.data', 'pglite')
  return dir === 'memory' ? 'PGlite trong bộ nhớ' : `PGlite ${dir}`
}

const day = (d: Date) => d.toISOString().replace('T', ' ').slice(0, 16) + ' UTC'

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help) return void console.log(USAGE)
  if (args.db && !process.env.DATABASE_URL) process.env.PGLITE_DIR = path.resolve(args.db)
  console.log(`DB: ${where()}`)
  const db = await getDb()

  const user = args.target ? await findUser(db, args.target) : undefined
  if (!user) {
    if (args.target) console.log(`Không tìm thấy người chơi "${args.target}".`)
    const recent = await recentPlayers(db)
    if (recent.length === 0) return void console.log('DB chưa có người chơi nào. Mở game một lần để có tài khoản khách.')
    console.log('10 người chơi mở game gần nhất:')
    console.table(
      recent.map((r) => ({
        id: r.id,
        email: r.email ?? (r.isGuest ? '(khách)' : ''),
        'tên hiện': r.displayName ?? '',
        cá: r.catches,
        tạo: day(r.createdAt),
        'mở gần nhất': day(r.lastSeenAt),
      })),
    )
    console.log(USAGE)
    process.exitCode = args.target ? 1 : 0
    return
  }

  const plan = await planUnlock(db, user)
  const hide = !args.keepBoards
  console.log(`Người chơi: ${user.displayName ?? '(chưa có tên)'} · ${user.email ?? (user.isGuest ? 'khách' : 'Google')} · id ${user.id}`)
  console.log('Sẽ đổi:')
  for (const line of describePlan(plan, hide)) console.log(`  - ${line}`)

  if (!args.yes) {
    const rl = createInterface({ input: process.stdin, output: process.stdout })
    const answer = (await rl.question('Ghi vào DB? [y/N] ')).trim().toLowerCase()
    rl.close()
    if (answer !== 'y' && answer !== 'yes' && answer !== 'c' && answer !== 'có') return void console.log('Không đổi gì.')
  }

  const v = await applyUnlock(db, plan, hide)
  if (v < 0) {
    console.log('Bản lưu vừa đổi trong lúc chạy (game đang mở và vừa lưu). Không ghi gì. Đóng tab game rồi chạy lại.')
    process.exitCode = 1
    return
  }
  console.log(`Xong (bản lưu version ${plan.version} → ${v}). Tải lại trang game để thấy.`)
}

main()
  .catch((e: unknown) => {
    console.error((e as Error).message ?? e)
    // PGlite chỉ mở được ở một tiến trình: npm run dev / npm start đang giữ thư mục
    if (e instanceof FolderInUse) console.error('Dừng `npm run dev` (hoặc `npm start`) rồi chạy lại lệnh này.')
    process.exitCode = 1
  })
  .finally(() => closeDb())
