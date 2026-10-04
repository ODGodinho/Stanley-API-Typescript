import type { RequestContainerInterface } from "#types";
import type { TypedInject, TypedMultiInject } from "@inversifyjs/strongly-typed";
import { inject, multiInject } from "inversify";

export const $inject = inject as TypedInject<RequestContainerInterface>;

export const $multiInject = multiInject as TypedMultiInject<RequestContainerInterface>;
