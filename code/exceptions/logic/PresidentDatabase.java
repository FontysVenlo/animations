package logic;

import entities.President;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;
import java.util.stream.Stream;

public class PresidentDatabase {

    private List<President> presidents = new ArrayList<>();

    public void load(String fileName) throws IOException {
        try (Stream<String> lines = Files.lines(Path.of(fileName))) { // @db.open
            presidents = lines // @db.read
                    .map(line -> line.split(","))
                    .map(parts -> new President(parts[0], Integer.parseInt(parts[1]), Integer.parseInt(parts[2])))
                    .collect(Collectors.toCollection(ArrayList::new));
        } // @db.close
    } // @db.loadEnd

    public President searchByName(String name) {
        return presidents.stream() // @db.search
                .filter(president -> president.getName().contains(name))
                .findFirst() // @db.findFirst
                .orElse(null); // @db.orElse
    }

    public void addPresident(President president) {
        presidents.add(president); // @db.add
    } // @db.addEnd

    public int size() {
        return presidents.size(); // @db.size
    }
}
