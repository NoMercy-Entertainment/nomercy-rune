// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

// netstandard2.0 has no IsExternalInit. The compiler needs the type for records and init setters.
namespace System.Runtime.CompilerServices
{
    internal static class IsExternalInit { }
}
