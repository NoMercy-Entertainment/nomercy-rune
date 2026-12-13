// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

import { describe, expect, expectTypeOf, it } from 'vitest';
import type { PageSlot, UiAction } from '../src/index.ts';
import type { ComponentProps, ProductTileProps, SetComponent } from './generated/reference-set.ts';

const label = (component: SetComponent): string | undefined => {
  if (component.component === 'ProductTile')
    return component.props.price;

  if (component.component === 'ShopRow')
    return component.props.next;

  return undefined;
};

describe('the generated types of the reference set', () => {
  it('narrow a SetComponent on "component" to its own props, with no cast', () => {
    const tile: SetComponent = {
      component: 'ProductTile',
      props: {
        price: '5.50',
        shows: 'product/1',
        title: 'Lamp',
      },
    };

    expect(label(tile)).toBe('5.50');

    if (tile.component === 'ProductTile') {
      expectTypeOf(tile.props).toEqualTypeOf<ProductTileProps>();
      expectTypeOf(tile.props.price).toEqualTypeOf<string | undefined>();
      expectTypeOf(tile.props.shows).toEqualTypeOf<string | undefined>();
    }
  });

  it('maps every wire name to its props type', () => {
    expectTypeOf<ComponentProps['ProductTile']>().toEqualTypeOf<ProductTileProps>();
    expectTypeOf<ProductTileProps['actions']>().toEqualTypeOf<readonly UiAction[] | undefined>();
    expectTypeOf<ProductTileProps['on']>().not.toBeNever();
  });

  it('derives the shared wire types from their field lists', () => {
    expectTypeOf<PageSlot['link']>().toEqualTypeOf<string>();
    expectTypeOf<PageSlot['plugin']>().toEqualTypeOf<string | undefined>();
    expectTypeOf<PageSlot['key']>().toEqualTypeOf<readonly string[]>();
  });
});
