import { mysqlClient } from "../../config.js";

export const fetchOneBoltContentEntry = async (id) => {
  const result = await mysqlClient.connection.execute(
    `
    select
      c.id content_id,
      c.title,
      c.published_at,
      c.modified_at,
      (
        select JSON_ARRAYAGG(fields) from
        (
          select
            f.content_id content_id,
            JSON_OBJECT(
              'order', pf.sortorder,
              'data', JSON_OBJECTAGG(f.name, JSON_EXTRACT(ft.value, '$'))
            ) fields

          from
            bolt_field f
            inner join bolt_field_translation ft on f.id=ft.translatable_id
            left join bolt_field pf on f.parent_id=pf.id

          where
            c.id=f.content_id
            and ft.value <> '[""]'

          group by
            pf.id

          order by
            pf.sortorder asc
        ) content_body
        group by content_id
      ) fields,
      (
        select JSON_OBJECTAGG(type, slugs) from
        (
          select
            c.id, t.type, JSON_ARRAYAGG(t.slug) slugs

          from
            bolt_taxonomy_content tc
            inner join bolt_taxonomy t on tc.taxonomy_id=t.id

          where
            c.id=tc.content_id
            and t.slug <> ''

          group by c.id, t.type
        ) content_taxonomies
        group by id
      ) taxonomy

    from
      bolt_content c

    where
      c.published_at is not null
      and c.id=?
  `,
    [id],
  );

  return result[0][0];
};
