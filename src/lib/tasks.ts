import "server-only";
import { query } from "./db";
import type { ChecklistItem, PropertyValue, Task } from "./types";

type TaskRow = {
  id: string;
  title: string;
  done: boolean;
  scalar_values: { property_id: string; value: string | number | boolean }[];
  option_values: { property_id: string; multiple: boolean; option_ids: string[] }[];
  checklist_values: { property_id: string; items: ChecklistItem[] }[];
};

/** A workspace's tasks: open ones first, newest first, with their property values. */
export async function listTasks(workspaceId: string): Promise<Task[]> {
  const { rows } = await query<TaskRow>(
    `SELECT t.id, t.title, t.completed_at IS NOT NULL AS done,
            COALESCE(
              (SELECT json_agg(json_build_object(
                        'property_id', v.property_id,
                        'value', COALESCE(
                          to_json(v.text_value),
                          to_json(v.number_value),
                          to_json(v.boolean_value),
                          to_json(to_char(v.date_value, 'YYYY-MM-DD')),
                          to_json(to_char(v.datetime_value, 'YYYY-MM-DD"T"HH24:MI'))
                        )))
                 FROM task_values v WHERE v.task_id = t.id),
              '[]'::json
            ) AS scalar_values,
            COALESCE(
              (SELECT json_agg(json_build_object(
                        'property_id', g.property_id,
                        'multiple', g.type = 'multi_select',
                        'option_ids', g.option_ids))
                 FROM (SELECT ov.property_id, p.type,
                              json_agg(ov.option_id ORDER BY o.position) AS option_ids
                         FROM task_option_values ov
                         JOIN task_property_options o ON o.id = ov.option_id
                         JOIN task_properties p ON p.id = ov.property_id
                        WHERE ov.task_id = t.id
                        GROUP BY ov.property_id, p.type) g),
              '[]'::json
            ) AS option_values,
            COALESCE(
              (SELECT json_agg(json_build_object('property_id', g.property_id, 'items', g.items))
                 FROM (SELECT c.property_id,
                              json_agg(json_build_object('id', c.id, 'text', c.text, 'done', c.done)
                                       ORDER BY c.position) AS items
                         FROM task_checklist_items c
                        WHERE c.task_id = t.id
                        GROUP BY c.property_id) g),
              '[]'::json
            ) AS checklist_values
       FROM tasks t
      WHERE t.workspace_id = $1 AND t.deleted_at IS NULL
      ORDER BY t.completed_at IS NOT NULL, t.created_at DESC`,
    [workspaceId],
  );

  return rows.map((row) => {
    const values: Record<string, PropertyValue> = {};
    for (const { property_id, value } of row.scalar_values) values[property_id] = value;
    for (const { property_id, multiple, option_ids } of row.option_values) {
      values[property_id] = multiple ? option_ids : option_ids[0];
    }
    for (const { property_id, items } of row.checklist_values) values[property_id] = items;
    return { id: row.id, title: row.title, done: row.done, values };
  });
}
