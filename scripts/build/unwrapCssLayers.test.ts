import { describe, expect, it } from "vitest";
import { unwrapCssLayers } from "./unwrapCssLayers.js";

describe("unwrapCssLayers", () => {
  it("removes a layer order statement", () => {
    expect(unwrapCssLayers("@layer theme,base,utilities;a{color:red}")).toBe("a{color:red}");
  });

  it("replaces a layer block with its contents", () => {
    expect(unwrapCssLayers("@layer base{a{color:red}b{color:blue}}c{top:0}")).toBe(
      "a{color:red}b{color:blue}c{top:0}",
    );
  });

  it("unwraps an anonymous layer", () => {
    expect(unwrapCssLayers("@layer{a{color:red}}")).toBe("a{color:red}");
  });

  it("keeps a nested at-rule inside a layer", () => {
    expect(unwrapCssLayers("@layer utilities{@media (width>=40rem){a{color:red}}b{top:0}}")).toBe(
      "@media (width>=40rem){a{color:red}}b{top:0}",
    );
  });

  it("unwraps a layer nested in a layer", () => {
    expect(unwrapCssLayers("@layer outer{@layer inner{a{color:red}}b{top:0}}")).toBe(
      "a{color:red}b{top:0}",
    );
  });

  it("ignores braces and @layer inside a string", () => {
    const css = '@layer base{a::after{content:"} @layer x{"}b{top:0}}';
    expect(unwrapCssLayers(css)).toBe('a::after{content:"} @layer x{"}b{top:0}');
  });

  it("ignores braces and @layer inside a comment", () => {
    const css = "@layer base{/* } @layer y { */a{color:red}}";
    expect(unwrapCssLayers(css)).toBe("/* } @layer y { */a{color:red}");
  });

  it("handles the readable form with whitespace", () => {
    const css = "@layer a, b;\n\n@layer a {\n  .x {\n    top: 0;\n  }\n}\n";
    expect(unwrapCssLayers(css)).toBe("\n\n\n  .x {\n    top: 0;\n  }\n\n");
  });

  it("leaves CSS without layers unchanged", () => {
    const css = "@media (min-width:1px){a{color:red}}@property --x{syntax:'*';inherits:false}";
    expect(unwrapCssLayers(css)).toBe(css);
  });
});
