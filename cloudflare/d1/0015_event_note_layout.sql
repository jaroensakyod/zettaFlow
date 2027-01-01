UPDATE entity_schemas SET fields = json_insert(fields, '$[#]', json('{"key":"noteLayout","label":"ตำแหน่งไฟล์ในบันทึก","type":"textarea","hidden":true}'))
WHERE kind='events' AND NOT EXISTS (SELECT 1 FROM json_each(fields) WHERE json_extract(value,'$.key')='noteLayout');
