import { mysqlClient } from "../../config.js";

export const fetchBoltContentIds = async (
  contentType,
  { limit, offset, where } = {},
) => {
  let limitSql = "";
  let offsetSql = "";
  let whereSql = "";

  if (limit && Number.isInteger(Number(limit))) {
    limitSql = `limit ${limit}`;
  }
  if (offset && Number.isInteger(Number(offset))) {
    offsetSql = `offset ${limit}`;
  }
  if (where) {
    whereSql = `where ${where}`;
  }

  const result = await mysqlClient.connection.execute(
    `
    select
      id
    from
      (
        select
          c.id,
          (
            select
              JSON_EXTRACT(ft.value, '$[0]')
            from
              bolt_field f
              inner join bolt_field_translation ft on f.id=ft.translatable_id
            where
              f.content_id=c.id
              and f.name='posttype'
          ) posttype,
          (
            select
              JSON_EXTRACT(ft.value, '$[0]')
            from
              bolt_field f
              inner join bolt_field_translation ft on f.id=ft.translatable_id
            where
              f.content_id=c.id
              and f.name='subsite'
          ) subsite
        from
          bolt_content c
        where
          content_type=?
          and published_at is not null
          and published_at > '2018-09-01'
        order by
          published_at desc
      ) content
    ${whereSql}
    ${limitSql}
    ${offsetSql}
  `,
    [contentType],
  );

  return result[0].map((row) => row.id);
};
