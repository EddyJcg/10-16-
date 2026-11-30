-- supabase/product-code-entries.sql, supabase/product-info-controls.sql, supabase/fifo.sql 실행 후에 실행하세요.
-- 품명을 품번 코드(AB_CD)가 아닌 품번 항목명(선택1_선택2)으로 저장하도록 기존 데이터를 변환합니다. 여러 번 실행해도 안전합니다.
begin;

alter table public.product_code_entries
  drop constraint if exists product_code_entries_name_label_no_underscore;
alter table public.product_code_entries
  add constraint product_code_entries_name_label_no_underscore
  check (group_key not in ('name_prefix','name_part') or position('_' in label) = 0);

-- 품번 코드 형식의 품명(AB_CD)을 항목명 형식으로 바꿉니다. 등록되지 않은 코드는 바꾸지 않습니다.
create or replace function public.product_name_to_label(p_name text)
returns text language sql stable set search_path = '' as $$
  select case when p_name ~ '^[A-Z0-9]{2}_[A-Z0-9]{2}$' then (
    select np.label from public.product_code_entries np
    where np.group_key = 'name_prefix' and np.code = split_part(p_name, '_', 1)
  ) || '_' || (
    select npt.label from public.product_code_entries npt
    where npt.group_key = 'name_part' and npt.code = split_part(p_name, '_', 2)
  ) end;
$$;

-- 품목정보의 품명 변경은 불변 규칙 트리거가 막으므로 이 변환 중에만 끕니다.
alter table public.stock_products disable trigger stock_product_info_immutable;
update public.stock_products
set product_name = public.product_name_to_label(product_name)
where public.product_name_to_label(product_name) is not null;
alter table public.stock_products enable trigger stock_product_info_immutable;

update public.sales_orders
set product_name = public.product_name_to_label(product_name)
where public.product_name_to_label(product_name) is not null;

drop function public.product_name_to_label(text);

commit;
