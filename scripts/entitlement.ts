// Cấp hay thu hồi tay một quyền sở hữu (món trả tiền thật, issue #2) khi hỗ trợ người chơi: mua mà chưa nhận được,
// hoàn tiền, cấp nhầm. Chạy trên máy của chủ dự án, không có trên site, không có đường API nào.
//
//   npm run entitlement -- list   <email Google | id người chơi | tên hiện>
//   npm run entitlement -- grant  <người chơi> --sku <mã món> [--yes]
//   npm run entitlement -- revoke <người chơi> --sku <mã món> [--yes]
//   (thêm --db <thư mục PGlite> để chọn DB; có DATABASE_URL thì nối Postgres đó, giống npm run unlock)
//
// Cấp tay ghi nguồn 'admin'. Thu hồi xoá dòng quyền (cả quyền do mua); đơn hàng trong bảng orders giữ nguyên, đổi
// trạng thái hoàn tiền là việc của cổng thanh toán (issue #5). Game đang mở thì lần lưu kế tiếp tự bỏ món bị thu hồi.
import { createInterface } from 'node:readline/promises'
import path from 'node:path'
import { closeDb, getDb } from '../server/db/client'
import { FolderInUse } from '../server/db/lock'
import { grantEntitlement, listEntitlements, revokeEntitlement } from '../server/entitlements'
import { findUser } from '../server/unlock'

const USAGE = 'Cách dùng: npm run entitlement -- list|grant|revoke <email | id người chơi | tên hiện> [--sku <mã món>] [--yes] [--db <thư mục PGlite>]'

function parseArgs(argv: string[]) {
  const out = { action: '', target: '', sku: '', yes: false, db: undefined as string | undefined, help: false }
  const rest: string[] = []
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!
    if (a === '--yes' || a === '-y') out.yes = true
    else if (a === '--help' || a === '-h') out.help = true
    else if (a === '--db') out.db = argv[++i]
    else if (a.startsWith('--db=')) out.db = a.slice(5)
    else if (a === '--sku') out.sku = argv[++i] ?? ''
    else if (a.startsWith('--sku=')) out.sku = a.slice(6)
    else if (a.startsWith('-')) throw new Error(`Không hiểu tuỳ chọn ${a}. ${USAGE}`)
    else rest.push(a)
  }
  out.action = rest.shift() ?? ''
  out.target = rest.join(' ') // tên hiện có khoảng trắng: "Cần thủ 4821" không cần ngoặc
  return out
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (args.help || !['list', 'grant', 'revoke'].includes(args.action) || !args.target) return void console.log(USAGE)
  if (args.action !== 'list' && !args.sku) throw new Error(`Thiếu --sku. ${USAGE}`)
  if (args.db && !process.env.DATABASE_URL) process.env.PGLITE_DIR = path.resolve(args.db)
  const db = await getDb()
  const user = await findUser(db, args.target)
  if (!user) {
    console.log(`Không tìm thấy người chơi "${args.target}". Chạy \`npm run unlock\` (không đích) để xem người chơi gần đây.`)
    process.exitCode = 1
    return
  }
  console.log(`Người chơi: ${user.displayName ?? '(chưa có tên)'} · ${user.email ?? (user.isGuest ? 'khách' : 'Google')} · id ${user.id}`)
  const show = async () => {
    const list = await listEntitlements(db, user.id)
    if (list.length === 0) return void console.log('Chưa có quyền sở hữu nào.')
    console.table(list.map((e) => ({ sku: e.sku, nguồn: e.source, lúc: new Date(e.createdAt).toISOString() })))
  }
  if (args.action === 'list') return void (await show())

  if (!args.yes) {
    const rl = createInterface({ input: process.stdin, output: process.stdout })
    const verb = args.action === 'grant' ? 'Cấp' : 'Thu hồi'
    const answer = (await rl.question(`${verb} ${args.sku}? [y/N] `)).trim().toLowerCase()
    rl.close()
    if (answer !== 'y' && answer !== 'yes' && answer !== 'c' && answer !== 'có') return void console.log('Không đổi gì.')
  }
  if (args.action === 'grant') console.log((await grantEntitlement(db, user.id, args.sku, 'admin')) ? 'Đã cấp.' : 'Đã có từ trước, giữ nguyên.')
  else console.log((await revokeEntitlement(db, user.id, args.sku)) ? 'Đã thu hồi.' : 'Người này không có món đó.')
  await show()
}

main()
  .catch((e: unknown) => {
    console.error((e as Error).message ?? e)
    if (e instanceof FolderInUse) console.error('Dừng `npm run dev` (hoặc `npm start`) rồi chạy lại lệnh này.')
    process.exitCode = 1
  })
  .finally(() => closeDb())
