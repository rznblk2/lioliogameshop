package com.budiluhur.tokogame.security;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.web.util.matcher.IpAddressMatcher;
import org.springframework.stereotype.Component;

import java.util.Arrays;
import java.util.List;

@Component
public class StoreAccess {
    private final List<IpAddressMatcher> networks;

    public StoreAccess(@Value("${app.store.networks:127.0.0.1/32,::1/128}") String addresses) {
        networks = Arrays.stream(addresses.split(",")).map(String::trim)
                .filter(s -> !s.isEmpty()).map(IpAddressMatcher::new).toList();
    }

    public boolean allows(HttpServletRequest request) {
        return networks.stream().anyMatch(network -> network.matches(request));
    }
}
