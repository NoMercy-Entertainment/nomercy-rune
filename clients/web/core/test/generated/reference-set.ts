// Made by tools/generate-types.mjs from rune-contract.json. Do not edit.
import type { BaseProps, Text, UiAction } from '@nomercy-entertainment/rune';

export interface ProductTileProps extends BaseProps {
    readonly actions?: readonly UiAction[];
    readonly id?: string;
    readonly menu?: readonly UiAction[];
    readonly price?: string;
    readonly shows?: string;
    readonly target?: string;
    readonly title: Text;
}

export interface ShopFormProps extends BaseProps {
    readonly actions?: readonly UiAction[];
    readonly fields: readonly ({ readonly component: "ShopInput"; readonly props: ShopInputProps })[];
    readonly id?: string;
    readonly menu?: readonly UiAction[];
    readonly shows?: string;
    readonly target?: string;
    readonly title?: Text;
}

export interface ShopInputProps extends BaseProps {
    readonly actions?: readonly UiAction[];
    readonly id?: string;
    readonly menu?: readonly UiAction[];
    readonly shows?: string;
    readonly target?: string;
    readonly title: Text;
}

export interface ShopRowProps extends BaseProps {
    readonly actions?: readonly UiAction[];
    readonly id?: string;
    readonly items: readonly ({ readonly component: "ProductTile"; readonly props: ProductTileProps })[];
    readonly menu?: readonly UiAction[];
    readonly next?: string;
    readonly shows?: string;
    readonly target?: string;
    readonly title?: Text;
}

export interface TestGroupProps extends BaseProps {
    readonly actions?: readonly UiAction[];
    readonly id?: string;
    readonly items: readonly ({ readonly component: "TestInput"; readonly props: TestInputProps } | { readonly component: "TestTile"; readonly props: TestTileProps })[];
    readonly menu?: readonly UiAction[];
    readonly shows?: string;
    readonly target?: string;
    readonly title?: Text;
}

export interface TestInputProps extends BaseProps {
    readonly actions?: readonly UiAction[];
    readonly id?: string;
    readonly menu?: readonly UiAction[];
    readonly shows?: string;
    readonly target?: string;
    readonly title: Text;
}

export interface TestTileProps extends BaseProps {
    readonly actions?: readonly UiAction[];
    readonly id?: string;
    readonly menu?: readonly UiAction[];
    readonly shows?: string;
    readonly target?: string;
    readonly title: Text;
}

export interface ComponentProps {
    readonly ProductTile: ProductTileProps;
    readonly ShopForm: ShopFormProps;
    readonly ShopInput: ShopInputProps;
    readonly ShopRow: ShopRowProps;
    readonly TestGroup: TestGroupProps;
    readonly TestInput: TestInputProps;
    readonly TestTile: TestTileProps;
}

export type SetComponent =
    | { readonly component: "ProductTile"; readonly props: ProductTileProps }
    | { readonly component: "ShopForm"; readonly props: ShopFormProps }
    | { readonly component: "ShopInput"; readonly props: ShopInputProps }
    | { readonly component: "ShopRow"; readonly props: ShopRowProps }
    | { readonly component: "TestGroup"; readonly props: TestGroupProps }
    | { readonly component: "TestInput"; readonly props: TestInputProps }
    | { readonly component: "TestTile"; readonly props: TestTileProps }
