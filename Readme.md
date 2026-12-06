







GE-Guard Pay v2.0
ქართულენოვანი AI სავაჭრო აგენტი ფინანსური უფლებამოსილების დამოუკიდებელი კონტროლით

GAIA — ეროვნული AI ჰაკათონი 2026 | Hackathon MVP

პრობლემა და გადაწყვეტა
ქართული ონლაინ ვაჭრობის მომხმარებელს ხშირად უწევს სხვადასხვა მაღაზიის კატალოგის, ფასებისა და პირობების ხელით შედარება. AI აგენტისთვის შესყიდვის დელეგირება ამ პროცესს ამარტივებს, თუმცა წარმოშობს ახალ რისკებს: ბიუჯეტის გადაჭარბება, არასასურველი შესყიდვა, მავნე ინსტრუქციები და გაუმჭვირვალე ფინანსური გადაწყვეტილებები.

GE-Guard Pay აერთიანებს ქართულენოვან პროდუქტის ძიებას, შედარებას, მომხმარებლის მიერ განსაზღვრულ ფინანსურ მანდატს, დამოუკიდებელ წესებზე დაფუძნებულ Firewall-ს და შესყიდვის შემდგომი დავის დამუშავების პროტოტიპს. აგენტი პროდუქტის მოძიებაში ეხმარება მომხმარებელს; ფინანსური გადაწყვეტილება ცალკე სერვისში მოწმდება.

ფუნქციები და ინოვაცია
ქართულენოვანი ჩატი, კატალოგზე და ბიუჯეტზე დაფუძნებული შეთავაზებები, ფასების დიაპაზონები და პროდუქტის შედარება.
AP2-ის იდეით შთაგონებული მანდატი: ერთჯერადი და დღიური ლიმიტები, კატეგორიები, მოქმედების ვადა და HMAC ხელმოწერა. ეს არის პროტოკოლის კონცეფციის იმიტაცია და არა ოფიციალური AP2 შესაბამისობა.
დამოუკიდებელი Firewall: წესების შემოწმება, ცნობილი prompt-injection პატერნების დაბლოკვა, ტრანზაქციაზე მიბმული 10-წუთიანი ტოკენი და გამოყენებული ტოკენის ხელახალი commit-ის უარყოფა.
Human-in-the-loop: ერთჯერადი ლიმიტის ფარგლებში ALLOW, ლიმიტზე მაქსიმუმ 10%-ით მეტი თანხისთვის ESCALATE, უფრო დიდი თანხისთვის BLOCK; სხვა შეზღუდვებიც ძალაში რჩება.
SQLite-ზე შენახული აუდიტი, SHA-256/HMAC ჯაჭვის შემოწმება, მოთხოვნების სიხშირის შეზღუდვისა და idempotency-ის მექანიზმები.
რეგისტრაციისა და შესვლის API Supabase-ის მომხმარებელთა ცხრილით და salted PBKDF2-SHA256 პაროლის ჰეშებით.
გადახდის ინიციალიზაციის, სტატუსის, callback-ისა და ხარვეზის სიმულაციის კოდი.
ფოტოზე დაფუძნებული დაზიანების შეფასება Gemini-ით, დაბრუნების გადაწყვეტილების პროტოტიპი და დავის მტკიცებულებების ჩანაწერი.
ინოვაციაა არა უბრალოდ ჩატბოტი, არამედ AI-ის რეკომენდაციისა და ფინანსური უფლებამოსილების განცალკევება, ქართულენოვანი კომერციის კონტექსტში. გადაწყვეტილების მიზეზები აუდიტში აისახება.

სისტემის დიზაინი
მომხმარებელი
React UI :5173
FastAPI Orchestrator :8000
Gemini API
Catalog REST API :8001
Supabase / Mock catalog
Policy Firewall :8002
SQLite audit and policy state
TBC adapter - test only
SQLite orders and disputes
Supabase users
ALLOW
ESCALATE
BLOCK
HITL request
Authorized request
Refund photo
კომპონენტი	ტექნოლოგია / ფუნქცია
Frontend	React 19, TypeScript, Vite, Tailwind CSS, Lucide
Orchestrator	Python, FastAPI, Uvicorn, HTTPX, Pydantic
AI	Google Gemini API, google-genai, ტექსტი და ფოტო; მოდელი კონფიგურირებადია
Catalog	FastAPI REST tools, Supabase, ლოკალური fallback
Firewall	Python, HMAC-SHA256, SQLite, წესებზე დაფუძნებული კონტროლი
Payment	TBC TPay API adapter, ლოკალური checkout / test flows
Storage	SQLite და Supabase
ძირითადი ფაილები: backend/main.py, backend/firewall.py, backend/mcp_server.py, backend/tbc_client.py, backend/security_and_dispute.py, frontend/.

რეალური და სატესტო კომპონენტები
კომპონენტი	სტატუსი
Gemini	რეალური API ინტეგრაცია; საჭიროა მოქმედი გასაღები და მოდელი; არსებობს ტექსტის fallback
ფინანსური Firewall	რეალური პროგრამული წესები და კრიპტოგრაფიული მექანიზმები; MVP, არა უსაფრთხოების სერტიფიკაცია
Supabase	რეალური სერვისის ინტეგრაცია; საჭიროა პროექტი, ცხრილები და შესაბამისი უფლებები
კატალოგი	მოდელირებული ქართული მაღაზიები (Zoommer, Alta, Elite, iPlus); ფასები და მარაგი არ წარმოადგენს დადასტურებულ live მონაცემებს
MCP	MCP-ის იდეაზე დაფუძნებული REST ინსტრუმენტები; ამ ვერსიაში სრული MCP transport და native LLM function calling არ არის დადასტურებული
AP2	მანდატის კონცეფციის ადგილობრივი იმიტაცია
გადახდა	დემოსთვის მხოლოდ sandbox; API adapter შეიცავს live endpoint-ების გამოყენების შესაძლებლობას, ამიტომ რეალური credentials არ გამოიყენოთ
Refund / disputes	გადაწყვეტილების და მტკიცებულებების MVP; რეალური საბანკო დაბრუნება ან მერჩანტთან დავის დასრულება არ არის გარანტირებული
Timeout	განზრახ შექმნილი სატესტო სცენარი
გაშვების ინსტრუქცია (Linux/macOS)
რეკომენდებულია Python 3.12 და Node.js 22.12+ (ან თავსებადი ახალი ვერსია). საჭიროა npm და Git.

git clone https://github.com/avto2006/ge-guard-pay.git
cd ge-guard-pay
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
cd ../frontend
npm install
cd ..
შექმენით backend/.env (ქვემოთ მხოლოდ მაგალითია; არ ატვირთოთ GitHub-ზე):

GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.1-flash-lite
GEMINI_VISION_MODEL=gemini-3.1-flash-lite
SUPABASE_URL=
SUPABASE_KEY=
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_USERS_TABLE=ge_guard_users
MCP_URL=http://127.0.0.1:8001
FIREWALL_URL=http://127.0.0.1:8002
FRONTEND_PUBLIC_URL=http://127.0.0.1:5173
TOTAL_CARD_BUDGET=5000
Gemini-ის მოდელი შეცვალეთ ანგარიშზე ხელმისაწვდომი მოდელით. Supabase რეგისტრაციისთვის საჭიროა ge_guard_users ცხრილი: id (UUID default), full_name, email (unique), password_hash. კატალოგისთვის product_catalog ცხრილის სქემა იხილეთ mcp_server.py-ის _seed_supabase_catalog ფუნქციაში; product_id უნდა იყოს unique. კატალოგის fallback მუშაობს Supabase-ის გარეშეც, მაგრამ რეგისტრაცია მოითხოვს კონფიგურირებულ Supabase-ს. Service role გასაღები მხოლოდ Backend-ში შეინახეთ.

გადახდის უსაფრთხოება: TBC-ის რეალური გასაღებები არ ჩაწეროთ. მიმდინარე adapter-ს აქვს production endpoint-ზე გადასვლის შესაძლებლობა და credentials-ის გარეშე გადახდის ინიციალიზაცია შეიძლება დასრულდეს შეცდომით. სრული გადახდის დემოსთვის საჭიროა adapter-ის sandbox-only რეჟიმში დამატებითი გამართვა; მანამდე აჩვენეთ მანდატის შეფასება, HITL და ხარვეზის სიმულაცია, რეალური თანხის გარეშე.

გახსენით ოთხი Terminal პროექტის ძირეული დირექტორიიდან:

# Terminal 1 — catalog
cd backend && .venv/bin/python mcp_server.py
# Terminal 2 — firewall (გარემოს ცვლადები პროცესში გადაეცით)
cd backend
export GE_GUARD_AUDIT_SECRET="$(.venv/bin/python -c 'import secrets; print(secrets.token_hex(32))')"
.venv/bin/python firewall.py
# Terminal 3 — orchestrator
cd backend && .venv/bin/python main.py
# Terminal 4 — frontend
cd frontend && npm run dev
Firewall-ის გასაღები განმეორებითი გაშვებისთვის უსაფრთხოდ შეინახეთ და იგივე გამოიყენეთ, რათა ძველი მანდატისა და აუდიტის ხელმოწერები კვლავ შემოწმდეს. დემოსთვის გამოიყენეთ ცალკე სუფთა სატესტო ბაზა. start.sh შეიცავს კონკრეტული კომპიუტერის Desktop მისამართებს, ამიტომ ზემოთ მოცემული ხელით გაშვება უფრო პორტაბელურია.

გახსენით http://127.0.0.1:5173 . სერვისების შემოწმება:

curl http://127.0.0.1:8000/api/health
curl http://127.0.0.1:8001/health
curl http://127.0.0.1:8002/health
დემო და ჰაკათონის მიმართულებები
დააყენეთ ფინანსური მანდატი და დასაშვები კატეგორიები.
ქართულად მოითხოვეთ ტელეფონის მოძიება და შედარება.
აჩვენეთ ლიმიტში მოქცეული, +10%-იანი და აკრძალული შესყიდვის გადაწყვეტილებები, რეალური გადახდის გარეშე.
სცადეთ ლიმიტის გვერდის ავლის ტექსტური მოთხოვნა და აჩვენეთ აუდიტი.
აჩვენეთ დაზიანებული პროდუქტის ფოტო-შეფასება და დავის ჩანაწერი, თუ დემო გარემოში ხელმისაწვდომია.
ძირითადი მიმართულებები: 01 Mandates & Human Control; 02 Agent Security & Red-Teaming; 04 Georgian Shopping Agent; 05 Post-purchase Refunds & Disputes (MVP). 03 Agent-Ready Georgian Merchant ნაწილობრივაა წარმოდგენილი მოდელირებული კატალოგითა და REST API-ით.

არსებული შეზღუდვები და შემდეგი ნაბიჯები
ეს არის ჰაკათონის პროტოტიპი, არა production-ready საგადახდო სისტემა.
სრულფასოვანი SMTP email verification, მომხმარებელზე მიბმული 15-წუთიანი დასტური და სესიის საფუძველზე ყველა ფინანსური endpoint-ის იზოლაცია ცალკე განვითარებული მიმართულებაა; მიმდინარე main-ში მათი სრული ინტეგრაცია არ არის დადასტურებული.
საჭიროა მკაცრი sandbox-only გადახდის რეჟიმი, მომხმარებლის იზოლაცია, callback-ის ავთენტიფიკაცია, ერთდროული ფინანსური ოპერაციების ტესტირება, refund-ის საბოლოო სტატუსის გადამოწმება და უსაფრთხოების დამატებითი ტესტები.
სრული MCP/AP2 ინტეგრაცია და რეალურ მერჩანტებთან დაკავშირება შემდგომი განვითარების მიზანია.
არ გამოიყენოთ რეალური ბარათები, თანხები ან მომხმარებელთა კონფიდენციალური მონაცემები.




