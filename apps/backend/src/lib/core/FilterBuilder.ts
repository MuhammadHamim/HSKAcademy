import { z } from "zod";

export const Operators = {
  EQUALS: "=",
  NOT_EQUALS: "!=",
  GREATER: ">",
  GREATER_EQUALS: ">=",
  LESS: "<",
  LESS_EQUALS: "<=",
  CONTAINS: "contains",
  NOT_CONTAINS: "not_contains",
  STARTS_WITH: "starts_with",
  ENDS_WITH: "ends_with",
  REGEX: "regex",
  IS_NULL: "is_null",
  IS_NOT_NULL: "is_not_null",
  IN: "in",
  NOT_IN: "not_in",
  BETWEEN: "between",
  NOT_BETWEEN: "not_between",
} as const;

export type Operator = (typeof Operators)[keyof typeof Operators];
export type Combinator = "and" | "or";
export const OrderDirection = ["asc", "desc"] as const;

export type FilterRule = {
  field: string;
  operator: Operator;
  value?: unknown;
};

export const FilterRuleSchema = z.object({
  field: z.string(),
  operator: z.nativeEnum(Operators),
  value: z.any(),
});

export type FilterRuleGroup = {
  combinator: Combinator;
  not?: boolean;
  rules: (FilterRule | FilterRuleGroup)[];
};

export const FilterRuleGroupSchema: z.ZodType<FilterRuleGroup> = z.lazy(() =>
  z.object({
    combinator: z.enum(["and", "or"]),
    not: z.boolean().optional(),
    rules: z.array(z.union([FilterRuleSchema, FilterRuleGroupSchema])),
  }),
);

export class FilterBuilder {
  static build(filter: FilterRuleGroup): Record<string, unknown> {
    return this.processRuleGroup(filter);
  }

  private static escapeRegex(str: string): string {
    return String(str).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  private static validateField(field: string): void {
    if (field.startsWith("$") || field.includes("..")) {
      throw new Error(`Invalid field name: ${field}`);
    }
  }

  private static processRuleGroup(
    group: FilterRuleGroup,
  ): Record<string, unknown> {
    const conditions = group.rules.map((rule) =>
      this.isRuleGroup(rule)
        ? this.processRuleGroup(rule)
        : this.processRule(rule),
    );

    if (conditions.length === 0) return {};

    const combinator = group.combinator === "and" ? "$and" : "$or";
    const result = { [combinator]: conditions };
    return group.not ? { $nor: [result] } : result;
  }

  private static processRule(rule: FilterRule): Record<string, unknown> {
    const { field, operator, value } = rule;
    this.validateField(field);

    switch (operator) {
      case Operators.EQUALS: return { [field]: value };
      case Operators.NOT_EQUALS: return { [field]: { $ne: value } };
      case Operators.GREATER: return { [field]: { $gt: value } };
      case Operators.GREATER_EQUALS: return { [field]: { $gte: value } };
      case Operators.LESS: return { [field]: { $lt: value } };
      case Operators.LESS_EQUALS: return { [field]: { $lte: value } };
      case Operators.CONTAINS:
        return { [field]: { $regex: this.escapeRegex(String(value)), $options: "i" } };
      case Operators.NOT_CONTAINS:
        return { [field]: { $not: { $regex: this.escapeRegex(String(value)), $options: "i" } } };
      case Operators.STARTS_WITH:
        return { [field]: { $regex: `^${this.escapeRegex(String(value))}`, $options: "i" } };
      case Operators.ENDS_WITH:
        return { [field]: { $regex: `${this.escapeRegex(String(value))}$`, $options: "i" } };
      case Operators.REGEX: return { [field]: { $regex: value } };
      case Operators.IS_NULL: return { [field]: null };
      case Operators.IS_NOT_NULL: return { [field]: { $ne: null } };
      case Operators.IN:
        return { [field]: { $in: Array.isArray(value) ? value : [value] } };
      case Operators.NOT_IN:
        return { [field]: { $nin: Array.isArray(value) ? value : [value] } };
      case Operators.BETWEEN: {
        if (!Array.isArray(value) || value.length !== 2) throw new Error("Between operator requires two values");
        return { [field]: { $gte: value[0], $lte: value[1] } };
      }
      case Operators.NOT_BETWEEN: {
        if (!Array.isArray(value) || value.length !== 2) throw new Error("Not between operator requires two values");
        return { $or: [{ [field]: { $lt: value[0] } }, { [field]: { $gt: value[1] } }] };
      }
      default: throw new Error(`Unknown operator: ${operator}`);
    }
  }

  private static isRuleGroup(rule: FilterRule | FilterRuleGroup): rule is FilterRuleGroup {
    return "rules" in rule;
  }
}
