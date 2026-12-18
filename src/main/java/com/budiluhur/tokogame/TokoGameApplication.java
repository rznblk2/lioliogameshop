package com.budiluhur.tokogame;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class TokoGameApplication {

    public static void main(String[] args) {
        SpringApplication.run(TokoGameApplication.class, args);
    }
}
