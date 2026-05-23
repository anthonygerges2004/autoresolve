import { CustomScalar, Scalar } from '@nestjs/graphql';
import { Kind, ValueNode } from 'graphql';

/**
 * Arbitrary-JSON scalar for GraphQL.
 *
 * Lets resolvers expose dynamic / loosely-typed payloads (e.g. dashboard
 * summaries, settings blobs, audit records) without modelling every field
 * with @ObjectType. Use the `JSON` type name in your SDL / type registry.
 */
@Scalar('JSON', () => Object)
export class JsonScalar implements CustomScalar<unknown, unknown> {
  description =
    'Arbitrary JSON value (object, array, string, number, boolean, or null).';

  serialize(value: unknown): unknown {
    return value;
  }

  parseValue(value: unknown): unknown {
    return value;
  }

  parseLiteral(ast: ValueNode): unknown {
    return this.parseAstValue(ast);
  }

  private parseAstValue(ast: ValueNode): unknown {
    switch (ast.kind) {
      case Kind.STRING:
      case Kind.BOOLEAN:
        return ast.value;
      case Kind.INT:
      case Kind.FLOAT:
        return Number(ast.value);
      case Kind.OBJECT: {
        const obj: Record<string, unknown> = {};
        for (const field of ast.fields) {
          obj[field.name.value] = this.parseAstValue(field.value);
        }
        return obj;
      }
      case Kind.LIST:
        return ast.values.map((v) => this.parseAstValue(v));
      case Kind.NULL:
        return null;
      default:
        return null;
    }
  }
}
