UPDATE public.entity_schemas SET fields = fields || '[{"key":"noteLayout","label":"ตำแหน่งไฟล์ในบันทึก","type":"textarea","hidden":true}]'::jsonb
WHERE kind='events' AND NOT fields @> '[{"key":"noteLayout"}]'::jsonb;
