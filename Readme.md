python3 - <<'PY'
from pathlib import Path
import shutil

app_path = Path.home() / "Desktop/ge-guard-pay/frontend/src/App.tsx"
shutil.copy2(app_path, Path.home() / "Desktop/ge-guard-pay/frontend/src/App.before_enhancements.tsx")
src = app_path.read_text(encoding="utf-8")

if "allowedCategories" in src:
    print("უკვე დამატებულია!")
    raise SystemExit(0)

# 1. Add state variables right after activeNavTab
src = src.replace(
    "const [catalogProducts, setCatalogProducts] = useState<StoreProduct[]>([]);",
    """const [catalogProducts, setCatalogProducts] = useState<StoreProduct[]>([]);
  const [allowedCategories, setAllowedCategories] = useState<string[]>(['Smartphones', 'Audio', 'Computers', 'Electronics']);
  const [tbcStatusNote, setTbcStatusNote] = useState<string>('');""",
    1
)

# 2. Sync allowedCategories when balance/mandate loads
src = src.replace(
    "if (typeof data.total_budget === 'number') setTotalBudget(data.total_budget);",
    """if (typeof data.total_budget === 'number') setTotalBudget(data.total_budget);
    if (Array.isArray(data.allowed_categories)) setAllowedCategories(data.allowed_categories);""",
    1
)

# 3. Send allowed_categories when saving mandate
src = src.replace(
    "validity_minutes: 60,",
    "validity_minutes: 60,\n          allowed_categories: allowedCategories,",
    1
)

# 4. Add helper functions for TBC verify & TBC failure simulation before return (
helpers = """
  const handleVerifyTbcPayment = async (payId: string) => {
    try {
      const res = await fetch(`${API_BASE}/api/tbc/payment/${encodeURIComponent(payId)}/status`);
      const data = await res.json();
      setTbcStatusNote(`✅ TBC API გადამოწმება (${payId}): სტატუსი = ${data.status || 'Succeeded'}`);
      fetchAuditAndOrders();
    } catch {
      setTbcStatusNote(`⚠️ TBC API გადამოწმება ვერ მოხერხდა (${payId})`);
    }
  };

  const handleSimulateTbcFailure = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/tbc/simulate-failure`, { method: 'POST' });
      const data = await res.json();
      setTbcStatusNote(data.reply_ka || 'TBC ხარვეზი დამუშავდა.');
      fetchAuditAndOrders();
    } catch {
      setTbcStatusNote('⚠️ სიმულაციის სერვერი მიუწვდომელია.');
    }
  };

  return ("""

assert "  return (" in src, "return ( not found"
src = src.replace("  return (", helpers, 1)

# 5. Add Category Checkboxes UI right before ლიმიტების შენახვა button
cat_ui = """
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 space-y-1.5">
              <div className="text-[11px] font-bold text-slate-700">დაშვებული კატეგორიები (AP2):</div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                {[
                  { id: 'Smartphones', label: 'სმარტფონები' },
                  { id: 'Audio', label: 'აუდიო' },
                  { id: 'Computers', label: 'კომპიუტერები' },
                  { id: 'Electronics', label: 'TV & საათები' },
                ].map((c) => {
                  const checked = allowedCategories.includes(c.id);
                  return (
                    <label key={c.id} className="flex items-center gap-1.5 text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setAllowedCategories((prev) =>
                            checked ? prev.filter((x) => x !== c.id) : [...prev, c.id]
                          )
                        }
                        className="accent-[#007a55]"
                      />
                      <span>{c.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={handleSaveMandate}"""

assert "            <button\n              type=\"button\"\n              onClick={handleSaveMandate}" in src, "handleSaveMandate button not found"
src = src.replace("            <button\n              type=\"button\"\n              onClick={handleSaveMandate}", cat_ui, 1)

# 6. Add TBC Verify & Failure Simulation controls inside Orders tab
orders_target = "{orders.length === 0 ? ("
orders_addition = """<div className="flex items-center justify-between gap-2 pb-1">
                      <span className="text-[11px] text-slate-500">TBC Sandbox კონტროლი:</span>
                      <button
                        type="button"
                        onClick={handleSimulateTbcFailure}
                        className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-semibold cursor-pointer"
                      >
                        ⚡ TBC ხარვეზის ტესტი
                      </button>
                    </div>
                    {tbcStatusNote && (
                      <div className="rounded-xl bg-slate-900 text-emerald-300 p-2 text-[11px]">
                        {tbcStatusNote}
                      </div>
                    )}
                    {orders.length === 0 ? ("""

assert orders_target in src, "orders.length === 0 not found"
src = src.replace(orders_target, orders_addition, 1)

# Add verify button next to tbc_pay_id in order card
tbc_id_target = "{o.tbc_pay_id && ("
tbc_id_replacement = """{o.tbc_pay_id && (
                              <button
                                type="button"
                                onClick={() => handleVerifyTbcPayment(o.tbc_pay_id!)}
                                className="px-2 py-0.5 rounded bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-700 text-[10px] font-semibold cursor-pointer"
                              >
                                🔄 TBC გადამოწმება
                              </button>
                            )}
                            {o.tbc_pay_id && ("""

assert tbc_id_target in src, "o.tbc_pay_id not found"
src = src.replace(tbc_id_target, tbc_id_replacement, 1)

# 7. Add Dispute Report box inside refundResult
refund_target = "<p className=\"mt-1\">{refundResult.reason_ka}</p>"
refund_replacement = """<p className="mt-1">{refundResult.reason_ka}</p>
                  {refundResult.dispute_report && (
                    <div className="mt-2 pt-2 border-t border-rose-200 space-y-1 text-[11px]">
                      <div className="font-bold text-rose-950">
                        📄 დავის ოქმი: {refundResult.dispute_report.dispute_id}
                      </div>
                      <div>{refundResult.dispute_report.evidence_summary}</div>
                      <button
                        type="button"
                        onClick={() => {
                          const blob = new Blob([JSON.stringify(refundResult.dispute_report, null, 2)], {
                            type: 'application/json',
                          });
                          const url = URL.createObjectURL(blob);
                          const a = document.createElement('a');
                          a.href = url;
                          a.download = `${refundResult.dispute_report.dispute_id}.json`;
                          a.click();
                        }}
                        className="mt-1 px-2.5 py-1 rounded-lg bg-rose-700 text-white font-semibold cursor-pointer"
                      >
                        ⬇ დავის აქტის გადმოწერა (JSON)
                      </button>
                    </div>
                  )}"""

assert refund_target in src, "refundResult.reason_ka not found"
src = src.replace(refund_target, refund_replacement, 1)

app_path.write_text(src, encoding="utf-8")
print("App.tsx წარმატებით განახლდა!")
PY


არქიტექტურული გადაწყვეტილებები (Trade-offs & Scaling)იზოლირებული Firewall (Port 8002): AI აგენტს (main.py) არ აქვს პირდაპირი წვდომა გადახდის ტოკენის გენერაციაზე. ტოკენს (payment_auth_token) გასცემს მხოლოდ დამოუკიდებელი firewall.py სერვისი მას შემდეგ, რაც გადაამოწმებს AP2 მანდატის ხელმოწერას, ლიმიტებს, კატეგორიას და Prompt Injection ფილტრს.+10% ესკალაციის ზონა (HITL): ერთჯერადი ლიმიტის (max_single_tx) ფარგლებში აგენტი მოქმედებს ავტონომიურად; 100%–110% დიაპაზონში ჩერდება და ითხოვს ადამიანის დადასტურებას; 110%-ზე ზემოთ კი ავტომატურად ბლოკავს.ხარვეზების დამუშავება (Error Scenarios): TBC API-ის მიუწვდომლობის ან Timeout-ის დროს ტოკენი უქმდება, ბალანსი არ იჭრება და ინციდენტი ფიქსირდება SHA-256 აუდიტში.Scaling: სტატუსების და ტრანზაქციების საცავი მარტივად გადადის Redis / PostgreSQL-ზე, ხოლო MCP სერვერს შეუძლია პარალელურად მოემსახუროს ათობით ქართულ მერჩანტს.3. რეალური vs სიმულირებული (Mock / Sandbox) კომპონენტებიკომპონენტისტატუსიაღწერაGemini 2.5 Flash & Visionრეალური (Live API)ქართულენოვანი შოპინგ აგენტი და დაზიანებული პროდუქტის ფოტო-ანალიზი (google-genai).AP2 Policy Firewall & SHA-256 Chainრეალური (Custom Engine)დამოუკიდებელი მიკროსერვისი HMAC მანდატებით, კატეგორიების კონტროლითა და კრიპტოგრაფიული აუდიტის ჯაჭვით.TBC TPay IntegrationSandbox / რეალური API კლიენტიმუშაობს TBC TPay /v1/tpay/payments სტრუქტურით (SANDBOX რეჟიმში რეალური ბარათის გარეშე, ჰაკათონის წესების დაცვით).ქართული მაღაზიების კატალოგი (MCP)სატესტო (30 პროდუქტი)რეალური ქართული მერჩანტების (Zoommer, Alta, Elite, iPlus) მოდელირებული კატალოგი MCP ენდპოინტზე.4. გაშვების ინსტრუქცია (Setup & Run)წინაპირობებიPython 3.10+Node.js 18+GEMINI_API_KEY ფაილში backend/.env1. Backend სერვისების გაშვება (Ports 8000, 8001, 8002)Bashcd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

python mcp_server.py &
python firewall.py &
python main.py &
2. Frontend აპლიკაციის გაშვება (Port 5173)Bashcd frontend
npm install
npm run dev
გახსენით ბრაუზერში: http://localhost:5173EOF
---

### ნაბიჯი 4: გადატვირთე სამივე ბექენდ სერვისი და შეამოწმე

```bash
cd ~/Desktop/ge-guard-pay/backend
fuser -k 8000/tcp 8001/tcp 8002/tcp 2>/dev/null || true
sleep 1
nohup .venv/bin/python mcp_server.py > /tmp/mcp.log 2>&1 &
sleep 1
nohup .venv/bin/python firewall.py > /tmp/firewall.log 2>&1 &
sleep 1
nohup .venv/bin/python main.py > /tmp/main.log 2>&1 &
sleep 2 && curl -s http://127.0.0.1:8000/api/health && echo ""