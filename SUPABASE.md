# 로그인 및 관리자 설정

## Supabase 적용

빈 DB에 처음 설치할 때는 SQL Editor에서 아래 순서대로 각 파일을 한 번씩 실행합니다. 순서가 맞지 않으면 `stock_summary` 뷰 컬럼 충돌(`cannot drop columns from view`)이 발생할 수 있으므로 순서를 지키고, 설치 후에는 이 파일들을 다시 실행하지 마세요.

0. `supabase/schema.sql`
1. `supabase/fifo.sql`
2. `supabase/item-asset-classification.sql`
3. `supabase/classification-value-management-edit.sql`
4. `supabase/procurement-schema.sql`
5. `supabase/classification-procurement-workflow.sql`
6. `supabase/vendor-management.sql`
7. `supabase/edit-records.sql`
8. `supabase/product-info-controls.sql`
9. `supabase/sales-order-vendor.sql`
10. `supabase/sales-order-groups.sql`
11. `supabase/product-type-and-edit-rules.sql`
12. `supabase/product-size.sql`
13. `supabase/product-code-entries.sql`
14. `supabase/product-name-label.sql`
15. `supabase/sales-status-workflow.sql`

기존 프로젝트를 업데이트할 때는 아래 안내를 따르세요. 기존 설치본에 최신 `schema.sql`을 다시 실행하는 방법도 이 문단에 그대로 적용됩니다.

Supabase 프로젝트의 **SQL Editor**에서 최신 `supabase/schema.sql` 전체를 실행합니다. 기존 로그인 방식으로 설정한 프로젝트도 같은 파일을 다시 실행하면 됩니다. 기존 재고는 유지됩니다.

새 기초·입고·출고 화면을 사용하려면 이후 **최신 `supabase/fifo.sql`**을 실행하세요. 기존 로그인 권한 함수는 유지하면서 FIFO 전용 테이블·조회 뷰·트랜잭션 함수 및 품목정보 등록 RPC를 설정하며, 기존 설치본에는 품목 색상·단위 컬럼을 추가합니다. 기존 품목의 단위는 `EA(개)`로 초기화됩니다. 기초재고와 입고는 `기본정보 → 품목정보`에 등록된 품번만 허용하고 등록된 단위를 거래마다 공통 적용합니다. 이미 기본 설정을 완료한 프로젝트도 최신 `fifo.sql` 전체를 다시 실행하세요. 새 화면의 입력 규칙은 [FIFO.md](FIFO.md)를 참고하세요.

사용자별 추가 항목 기능은 앱 화면에서 제거되었습니다. 과거에 `supabase/user-custom-fields.sql`을 적용한 경우 해당 스크립트가 만든 테이블과 데이터는 삭제하지 않고 보존합니다. 이 기능을 다시 설치하기 위해 해당 스크립트를 실행하지 마세요.

SQL은 공개 재고 권한을 제거하고, 관리자가 허용한 활성 계정만 재고를 사용하도록 RLS를 변경합니다. 버전 관리 및 Realtime은 유지합니다. 기존 공개 버전을 사용했다면 화면 배포와 별도로 이 SQL을 반드시 다시 적용하세요.

관리자 권한을 사용자 관리 화면에서 부여·해제하려면 기존 스키마 적용 후 **`supabase/user-admins.sql`**을 실행하세요. 이 SQL은 관리자 목록을 DB에 만들고 기존 초기 관리자 UUID를 등록합니다. 프로젝트에서 초기 관리자 UUID를 변경했거나 `ADMIN_USER_IDS`에 여러 명을 등록해 사용했다면, 이 SQL의 초기 등록 부분에 현재 관리자 UUID를 최대 3명까지 반영한 뒤 실행하세요. 권한 슬롯과 DB 함수가 동시 변경에서도 관리자 3명 제한 및 최소 1명의 관리자 유지를 강제합니다.

품목정보 현황의 등록자 표시, 수정 시 기입된 값 잠금, 규격 중복 방지를 적용하려면 `supabase/item-asset-classification.sql`과 `supabase/edit-records.sql` 적용 후 **`supabase/product-info-controls.sql`**을 실행하세요. 이 SQL은 신규 품목의 등록자 이름(계정 이름 또는 이메일)을 저장하고 품목 수정·규격 중복 규칙을 DB에서도 강제합니다. 기존 품목의 과거 등록자는 기록되어 있지 않으므로 현황에 `기존 등록자`로 표시됩니다. 이미 등록된 규격끼리 중복된 경우 SQL이 예시 규격을 알려주며 중단되므로, 기존 데이터를 정리한 뒤 다시 적용하세요.

품목의 SIZE 항목을 사용하려면 `supabase/product-type-and-edit-rules.sql` 적용 후 **`supabase/product-size.sql`**을 실행하세요. 이 SQL은 `stock_products.size` 컬럼을 추가하고, 품목 등록·수정 RPC와 `stock_summary` 뷰가 SIZE 값을 반환하도록 갱신합니다.
품번 항목(품목 자산 분류 › 품번 항목)을 사용하려면 **`supabase/product-code-entries.sql`**을 실행하세요. `product_code_entries` 테이블과 관리자 전용 등록 함수(`register_product_code_entry`)를 만들고, 품명 앞·뒤 2자리, 제품유형, SIZE, 색상의 기본 91개 항목을 넣습니다. 조회는 로그인 사용자 모두 가능하며 등록은 관리자만 가능합니다. 같은 구분 안에서 코드와 표시명은 중복될 수 없습니다. 품명은 항목명 형식(`선택1_선택2`)으로 저장되며, 기존 품명(`AB_CD`)을 항목명 형식으로 바꾸려면 **`supabase/product-name-label.sql`**을 추가로 실행하세요. 이 SQL은 품명 항목명에 `_`를 사용하지 못하도록 막고, 품목정보와 수주의 기존 품명을 변환합니다.

최초 관리자 UUID는 `1a5b77e2-e8b2-4f7f-980d-e1974834be5c`로 지정되어 있습니다. Supabase Authentication의 해당 계정이 실제로 존재하고 이메일과 비밀번호가 설정되어 있어야 합니다. SQL은 해당 계정에 재고 접근용 `app_metadata.inventory_access`를 부여합니다. 비밀번호는 SQL에 적지 않습니다.

## 이전 단순 재고 버전

`inventory_items`와 `supabase/received-date.sql`은 이전 단순 재고 버전의 데이터를 보존하기 위해 남겨둡니다. 새 화면은 `stock_*` 원장을 사용하며 기초일자·입고일자·출고일자를 거래별로 기록합니다. 기존 데이터에서 품번·규격 등 새 양식에 필요한 항목을 추정해 자동 이관하지 않습니다.

## Vercel 환경변수

Vercel 프로젝트 → **Settings → Environment Variables**에 다음 값을 등록하고 **Redeploy**합니다. 실제 사용할 Production / Preview 환경을 선택하세요.

| 이름 | 값 |
| --- | --- |
| `SUPABASE_URL` | `https://qizreakxgbtlmsxzkzog.supabase.co` |
| `SUPABASE_SECRET_KEY` | Supabase 프로젝트 Settings → API Keys의 서버용 secret 키 |

서버용 secret 키는 브라우저 설정 파일, Git, 채팅에 넣지 마세요. 기존 프로젝트의 `SUPABASE_SERVICE_ROLE_KEY`도 서버 대체 변수로 지원합니다. 일반 publishable key는 관리자 권한을 갖지 않으므로 서버용 키 대신 사용할 수 없습니다. 관리자 권한의 기준은 `supabase/user-admins.sql`에서 생성하는 DB 목록이며, 기존 `ADMIN_USER_IDS` 환경변수는 초기 관리자 이전에만 참고합니다.

Supabase Authentication 설정에서 신규 회원가입 허용을 끄는 것을 권장합니다. 이 앱은 자체 회원가입 화면을 제공하지 않으며, 재고 DB는 서버에서 부여하는 `app_metadata.inventory_access`도 검사하므로 임의로 가입한 계정은 재고에 접근할 수 없습니다.

## 관리자 사용

1. 재고 화면에서 관리자 계정으로 로그인하면 왼쪽 사이드바의 **관리자** 폴더에 **사용자 관리** 링크가 표시됩니다. 클릭하면 재로그인 없이 관리 화면이 열립니다. `/admin.html`을 먼저 연 경우에는 관리자 계정으로 로그인합니다. 일반 사용자는 관리자 폴더가 숨겨지며 주소로 직접 접근해도 재고 화면으로 돌아갑니다.
2. 이메일 아이디와 12~128자 비밀번호로 사용자 계정을 만듭니다. 관리자 생성 계정은 이메일 확인 완료 상태입니다.
3. 사용자 목록의 **정보 수정**에서 이메일과 새 비밀번호를 설정합니다. 비밀번호를 비워두면 기존 비밀번호를 유지합니다. 기존 비밀번호는 표시하거나 복구하지 않습니다.
4. **관리자 지정 / 관리자 해제**로 기존 활성 사용자에게 관리자 권한을 부여하거나 회수합니다. 관리자는 최대 3명이며 최소 1명을 유지합니다. 본인 권한은 다른 관리자가 해제해야 합니다.
5. **사용 중지 / 재활성화**로 일반 계정 접근을 관리합니다. 관리자 계정은 먼저 관리자 권한을 해제해야 사용 중지할 수 있습니다. 기존에 Supabase에서 직접 만든 일반 계정은 이 목록에서 재활성화해야 재고 접근 권한이 생깁니다.

관리자 화면은 사용자 삭제 대신 비활성화를 제공합니다. 관리자만 관리자 API와 사용자 관리 데이터를 조회·변경할 수 있으며, 권한 부여·회수는 DB 트랜잭션에서 최대 3명 제한을 검사합니다. `/admin.html` 직접 접근도 관리자 권한 확인 후에만 관리 화면을 표시합니다.

## 실행

- Vercel: 저장소에 연결된 배포가 완료되면 첫 주소(`/`)에서 재고 화면을 엽니다.
- 로컬 화면 확인: `python -m http.server 8000 --bind 127.0.0.1` 실행 후 `http://127.0.0.1:8000/inventory.html` 또는 `/admin.html`을 엽니다. Python 정적 서버에서는 `/api/admin-users`가 실행되지 않습니다. 관리자 기능은 Vercel 배포 또는 환경변수를 주입한 Vercel 개발 환경에서 확인합니다.
- 재고 화면과 관리자 화면은 현재 탭의 sessionStorage에 저장된 로그인 세션을 공유하므로 화면 이동과 F5·브라우저 새로고침 후에도 로그인을 유지합니다. 비밀번호는 저장하지 않습니다. 어느 화면에서든 로그아웃하면 공유 세션을 삭제하며, 일반적으로 탭을 닫으면 세션이 종료됩니다. 관리자 링크는 서버가 토큰과 관리자 UUID를 확인한 뒤 표시하며, 모든 사용자 관리 API 요청에서도 권한을 다시 검사합니다.
- 사용자 로그인·로그아웃 이력은 `supabase/user-auth-activity.sql` 적용 이후 발생한 것부터 기록됩니다. Supabase SQL Editor에서 이 파일을 실행하면 이력 테이블과 하루 한 번 1년 초과 기록을 삭제하는 `pg_cron` 작업이 설정됩니다. SQL 적용 전 이 앱에서 발생한 로그인·로그아웃은 활동 테이블에 저장되지 않아 자동으로 소급 복구되지 않습니다. 사용자 관리 화면에서 사용자 이메일 또는 로그인·로그아웃 유형으로 검색할 수 있으며, 이력 조회 API는 관리자만 사용할 수 있습니다. 테이블이 없으면 관리자 화면에 실행할 SQL 파일 경로가 안내됩니다.
- 재고 화면 상단의 **새로고침**은 페이지를 다시 열지 않고 재고·입출고 내역만 조회합니다. 작성 중인 입력과 로그인 상태를 유지합니다.

## 동시 작업

- Realtime 이벤트를 받으면 목록을 자동 조회합니다. 연결이 끊기거나 이벤트가 지연되어도 5초마다 조회합니다.
- 자동 조회는 작성 중인 입력값을 바꾸지 않습니다.
- 기초·입고·출고 입력은 `post_stock_movement` DB 함수에서 한 트랜잭션으로 처리합니다. 출고는 FIFO 잔량 차감과 배분 내역을 함께 기록하며, 부족하면 전체 취소합니다.
- 품목별 행 잠금과 요청 UUID로 동시 입출고 및 같은 저장 요청의 재전송을 보호합니다. 원가 이력을 보존하기 위해 확정 거래의 임의 수정·삭제 UI는 제공하지 않습니다.
- 계정을 사용 중지하면 DB가 기존 토큰의 재고 접근도 차단합니다. 열린 화면은 다음 자동 조회 시 접근을 종료합니다.

## 연결 및 검증

`supabase-config.js`에는 브라우저용 공개 URL과 publishable key만 사용합니다. secret / service_role 키는 넣지 않습니다. 기존 브라우저 로컬 재고는 자동으로 업로드하지 않습니다.

자동 테스트는 `node --test tests/*.cjs`로 실행합니다. FIFO SQL은 개발 의존성 PGlite의 실제 PostgreSQL 엔진에서 검증합니다. 관리자 API는 Vercel Node.js Function이며 Supabase SDK를 서버에서 사용합니다. 실제 운영 DB 검증에는 SQL 적용과 로그인 계정이 필요합니다.
