// -----------------------------------------------------------------------------
//  Copyright (c) NoMercy Entertainment
//
//  Licensed under the Apache License, Version 2.0. See LICENSE for details.
//
//  SPDX-License-Identifier: Apache-2.0
// -----------------------------------------------------------------------------

package tv.nomercy.rune.compose

import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import tv.nomercy.rune.ProblemKind
import tv.nomercy.rune.ReadProblem
import tv.nomercy.rune.asString

// What a view draws children with: the components inside one prop of the component.
public interface RuneNodeScope {
    public val component: String
    public val props: JsonObject

    // Draws the components that the prop `name` holds (nothing when it holds none).
    @Composable
    public fun Children(name: String)

    // The component raised an event: it runs the action that `on` holds under this name, with the payload as its values.
    public fun emit(event: String, payload: JsonElement? = null)
}

// A view takes the props of its component. A prop that holds components is drawn with `Children(name)`.
public typealias RuneView = @Composable RuneNodeScope.(props: JsonObject) -> Unit

private val reportingFallback: RuneView = { props ->
    val rune = rune()

    LaunchedEffect(Unit) {
        rune.client.store.addProblem(
            ReadProblem(
                ProblemKind.UnknownComponent,
                props["id"].asString() ?: component,
                "no usable view is registered for the component '$component'",
            ),
        )
    }
}

public class RuneRegistry {
    private val views = mutableMapOf<String, RuneView>()
    private var fallbackView: RuneView = reportingFallback

    public fun register(wireName: String, view: RuneView) {
        views[wireName] = view
    }

    public fun has(wireName: String): Boolean = wireName in views

    // The view of a name, or the fallback when the name has none.
    public fun resolve(wireName: String): RuneView = views[wireName] ?: fallbackView

    // The view for a component that is unknown or unusable. It draws nothing and reports the problem by default.
    public fun fallback(view: RuneView) {
        fallbackView = view
    }

    public fun fallbackView(): RuneView = fallbackView
}
