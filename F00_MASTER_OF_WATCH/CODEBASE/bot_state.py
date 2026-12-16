def hydrate(state, dict_name, keys):
    try:
        import modal
        d = modal.Dict.from_name(dict_name, create_if_missing=True)
        for k in keys:
            value = d.get(k)
            if value is not None:
                state[k] = value
    except Exception:
        pass
    return state


def flush(state, dict_name, keys):
    try:
        import modal
        d = modal.Dict.from_name(dict_name, create_if_missing=True)
        for k in keys:
            d.put(k, state.get(k))
    except Exception:
        pass
