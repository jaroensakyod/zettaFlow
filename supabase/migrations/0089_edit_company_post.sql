-- Keep the original post ID, author, publication date and all interactions.
create function public.feed_edit(p_company uuid,p_id uuid,p_kind text,p_body text,p_meta jsonb,p_images text[],p_before text[])
returns void language plpgsql security definer set search_path=public as $$
declare p company_posts; i text;
begin
 if member_role(p_company) is null then raise exception 'ไม่มีสิทธิ์'; end if;
 select * into p from company_posts where id=p_id and company_id=p_company and archived_at is null for update;
 if not found then raise exception 'ไม่พบโพสต์'; end if;
 if member_role(p_company)='viewer' or (member_role(p_company)<>'owner' and p.author_id is distinct from auth.uid())
 then raise exception 'ไม่มีสิทธิ์แก้ไขโพสต์'; end if;
 if p.kind is distinct from p_kind or p.images is distinct from p_before then raise exception 'โพสต์เปลี่ยนแล้ว กรุณาโหลดใหม่'; end if;
 if length(trim(coalesce(p_body,'')))not between 1 and 5000 then raise exception 'เขียนข้อความโพสต์ 1–5000 ตัวอักษร';end if;
 if p_kind<>'post' and length(trim(coalesce(p_meta->>'title','')))not between 1 and 120 then raise exception 'ใส่หัวข้อประกาศ';end if;
 if jsonb_typeof(coalesce(p_meta,'{}'))<>'object' or length(coalesce(p_meta,'{}')::text)>1000 then raise exception 'ข้อมูลประกาศไม่ถูกต้อง';end if;
 if cardinality(coalesce(p_images,'{}'))>10 then raise exception 'แนบรูปได้สูงสุด 10 รูป';end if;
 foreach i in array coalesce(p_images,'{}')loop
  if i !~ ('^'||p_company::text||'/'||p_id::text||'/[0-9](-[0-9a-f-]{36})?\.(webp|png|jpg)$')then raise exception 'รูปภาพไม่ถูกต้อง';end if;
 end loop;
 update company_posts set body=trim(p_body),meta=coalesce(p_meta,'{}'),images=coalesce(p_images,'{}') where id=p_id;
end$$;
revoke all on function public.feed_edit(uuid,uuid,text,text,jsonb,text[],text[]) from public,anon;
grant execute on function public.feed_edit(uuid,uuid,text,text,jsonb,text[],text[]) to authenticated;
